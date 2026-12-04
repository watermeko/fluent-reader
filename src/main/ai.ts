import { app, ipcMain, net } from "electron"
import type { WebContents } from "electron"
import {
    AIChatError,
    AIChatRequest,
    AIChatMessage,
    AIConfig,
    AIConnectionTestResult,
    AIViewConfig,
} from "../schema-types"
import { store } from "./settings"

const AI_CONFIG_STORE_KEY = "aiConfig"
const DEFAULT_AI_CONFIG: AIConfig = {
    baseURL: "https://api.openai.com/v1",
    apiKey: "",
    model: "",
}
const REQUEST_TIMEOUT = 5 * 60 * 1000
const TEST_TIMEOUT = 30 * 1000
const CHUNK_INTERVAL = 50

const controllers = new Map<string, AbortController>()
let initialized = false

class AIRequestError extends Error {
    constructor(message: string, readonly status?: number) {
        super(message)
    }
}

function getStoredConfig(): AIConfig {
    const config = store.get(AI_CONFIG_STORE_KEY, DEFAULT_AI_CONFIG)
    return {
        baseURL:
            typeof config.baseURL === "string"
                ? config.baseURL
                : DEFAULT_AI_CONFIG.baseURL,
        apiKey: typeof config.apiKey === "string" ? config.apiKey : "",
        model: typeof config.model === "string" ? config.model : "",
    }
}

function getViewConfig(config = getStoredConfig()): AIViewConfig {
    return {
        baseURL: config.baseURL,
        model: config.model,
        hasKey: !!config.apiKey,
    }
}

export function getAIConfig(): AIConfig {
    return getStoredConfig()
}

function chatEndpoint(baseURL: string): string {
    const value = baseURL.trim()
    if (!value) throw new AIRequestError("AI endpoint is not configured.")
    let url: URL
    try {
        url = new URL(value)
    } catch {
        throw new AIRequestError("AI endpoint is not a valid URL.")
    }
    if (url.protocol !== "http:" && url.protocol !== "https:")
        throw new AIRequestError("Only http and https endpoints are supported.")
    const path = url.pathname.replace(/\/+$/, "")
    if (!path.endsWith("/chat/completions"))
        url.pathname = `${path}/chat/completions`
    return url.toString()
}

function requestHeaders(config: AIConfig): Record<string, string> {
    const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "Accept": "text/event-stream",
    }
    if (config.apiKey) headers["Authorization"] = `Bearer ${config.apiKey}`
    return headers
}

function providerError(text: string): string {
    try {
        const data = JSON.parse(text)
        const message = data?.error?.message || data?.message
        if (typeof message === "string" && message.trim()) return message.trim()
    } catch {
        // Fall through to the raw response body.
    }
    const trimmed = text.trim()
    return trimmed.length > 500 ? `${trimmed.slice(0, 500)}…` : trimmed
}

function sendError(sender: WebContents, payload: AIChatError) {
    if (!sender.isDestroyed()) sender.send("ai:error", payload)
}

function sendDone(sender: WebContents, requestId: string, content: string) {
    if (!sender.isDestroyed()) sender.send("ai:done", { requestId, content })
}

function validMessages(messages: AIChatMessage[]): boolean {
    return (
        Array.isArray(messages) &&
        messages.length > 0 &&
        messages.every(
            message =>
                message &&
                typeof message.role === "string" &&
                typeof message.content === "string"
        )
    )
}

async function streamChat(sender: WebContents, request: AIChatRequest) {
    const { requestId } = request
    if (typeof requestId !== "string" || !requestId) return
    if (!validMessages(request.messages)) {
        sendError(sender, {
            requestId,
            message: "Invalid AI request.",
        })
        return
    }

    const config = getStoredConfig()
    let endpoint: string
    try {
        if (!config.model.trim())
            throw new AIRequestError("AI model is not configured.")
        endpoint = chatEndpoint(config.baseURL)
    } catch (err) {
        sendError(sender, {
            requestId,
            message: err instanceof Error ? err.message : String(err),
        })
        return
    }

    const controller = new AbortController()
    controllers.set(requestId, controller)
    let timedOut = false
    const timer = setTimeout(() => {
        timedOut = true
        controller.abort()
    }, REQUEST_TIMEOUT)

    let fullContent = ""
    let pendingDelta = ""
    let flushTimer: NodeJS.Timeout = null
    const flush = () => {
        if (flushTimer) {
            clearTimeout(flushTimer)
            flushTimer = null
        }
        if (!pendingDelta) return
        const delta = pendingDelta
        pendingDelta = ""
        if (!sender.isDestroyed()) sender.send("ai:chunk", { requestId, delta })
    }
    const append = (delta: string) => {
        if (!delta) return
        fullContent += delta
        pendingDelta += delta
        if (!flushTimer) flushTimer = setTimeout(flush, CHUNK_INTERVAL)
    }

    try {
        const response = await net.fetch(endpoint, {
            method: "POST",
            headers: requestHeaders(config),
            body: JSON.stringify({
                model: config.model,
                messages: request.messages,
                stream: true,
            }),
            signal: controller.signal,
        })

        if (!response.ok) {
            const text = await response.text().catch(() => "")
            throw new AIRequestError(
                providerError(text) ||
                    `AI service returned HTTP ${response.status}.`,
                response.status
            )
        }

        const contentType = response.headers.get("content-type") || ""
        if (!contentType.includes("text/event-stream")) {
            const text = await response.text()
            let content = text
            try {
                const data = JSON.parse(text)
                const value =
                    data?.choices?.[0]?.message?.content ??
                    data?.choices?.[0]?.text
                if (typeof value === "string") content = value
                if (data?.error?.message)
                    throw new AIRequestError(
                        providerError(text) || "AI service returned an error."
                    )
            } catch (err) {
                if (err instanceof AIRequestError) throw err
            }
            if (!content.trim())
                throw new AIRequestError(
                    "AI service returned an empty response."
                )
            append(content)
            flush()
            sendDone(sender, requestId, fullContent)
            return
        }

        if (!response.body)
            throw new AIRequestError("AI service returned an empty stream.")

        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ""
        let done = false

        const handleLine = (raw: string) => {
            const line = raw.replace(/\r$/, "")
            if (!line.startsWith("data:")) return
            const data = line.slice(5).trim()
            if (!data) return
            if (data === "[DONE]") {
                done = true
                return
            }
            let json: any
            try {
                json = JSON.parse(data)
            } catch {
                return
            }
            if (json?.error?.message)
                throw new AIRequestError(
                    providerError(JSON.stringify(json)) || "AI request failed."
                )
            const choice = json?.choices?.[0]
            const delta = choice?.delta?.content ?? choice?.text
            if (typeof delta === "string") append(delta)
        }

        while (!done) {
            const result = await reader.read()
            if (result.done) break
            buffer += decoder.decode(result.value, { stream: true })
            let index = buffer.indexOf("\n")
            while (index >= 0 && !done) {
                const line = buffer.slice(0, index)
                buffer = buffer.slice(index + 1)
                handleLine(line)
                index = buffer.indexOf("\n")
            }
        }
        if (!done && buffer.trim()) handleLine(buffer)

        flush()
        if (!fullContent.trim())
            throw new AIRequestError("AI service returned an empty response.")
        sendDone(sender, requestId, fullContent)
    } catch (err) {
        flush()
        if (timedOut) {
            sendError(sender, {
                requestId,
                message: "AI request timed out.",
            })
        } else if (controller.signal.aborted) {
            sendError(sender, {
                requestId,
                message: "AI request aborted.",
                aborted: true,
            })
        } else {
            sendError(sender, {
                requestId,
                message: err instanceof Error ? err.message : String(err),
            })
        }
    } finally {
        clearTimeout(timer)
        if (flushTimer) clearTimeout(flushTimer)
        controllers.delete(requestId)
    }
}

async function testConnection(): Promise<AIConnectionTestResult> {
    const config = getStoredConfig()
    if (!config.baseURL.trim() || !config.model.trim()) {
        return {
            ok: false,
            message: "AI endpoint and model must be configured.",
        }
    }
    let endpoint: string
    try {
        endpoint = chatEndpoint(config.baseURL)
    } catch (err) {
        return {
            ok: false,
            message: err instanceof Error ? err.message : String(err),
        }
    }

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), TEST_TIMEOUT)
    try {
        const response = await net.fetch(endpoint, {
            method: "POST",
            headers: requestHeaders(config),
            body: JSON.stringify({
                model: config.model,
                messages: [
                    { role: "user", content: "Reply with OK." },
                ] as AIChatMessage[],
                stream: false,
            }),
            signal: controller.signal,
        })
        const text = await response.text()
        if (!response.ok) {
            return {
                ok: false,
                status: response.status,
                message:
                    providerError(text) ||
                    `AI service returned HTTP ${response.status}.`,
            }
        }
        let content = text
        try {
            const data = JSON.parse(text)
            const value =
                data?.choices?.[0]?.message?.content ?? data?.choices?.[0]?.text
            if (typeof value === "string") content = value
        } catch {
            // Keep the raw response as a human-readable fallback.
        }
        return {
            ok: true,
            status: response.status,
            message: content.trim().slice(0, 200) || "OK",
        }
    } catch (err) {
        return {
            ok: false,
            message: controller.signal.aborted
                ? "Connection test timed out."
                : err instanceof Error
                ? err.message
                : String(err),
        }
    } finally {
        clearTimeout(timer)
    }
}

export function initAI() {
    if (initialized) return
    initialized = true

    ipcMain.handle("ai:get-config", () => getViewConfig())

    ipcMain.handle("ai:set-config", (_, config: Partial<AIConfig>) => {
        const current = getStoredConfig()
        const next: AIConfig = {
            baseURL:
                typeof config?.baseURL === "string"
                    ? config.baseURL.trim()
                    : current.baseURL,
            apiKey:
                typeof config?.apiKey === "string"
                    ? config.apiKey.trim()
                    : current.apiKey,
            model:
                typeof config?.model === "string"
                    ? config.model.trim()
                    : current.model,
        }
        store.set(AI_CONFIG_STORE_KEY, next)
        return getViewConfig(next)
    })

    ipcMain.handle("ai:test", () => testConnection())

    ipcMain.handle("ai:chat", (event, request: AIChatRequest) => {
        void streamChat(event.sender, request)
        return true
    })

    ipcMain.on("ai:abort", (_, requestId: string) => {
        controllers.get(requestId)?.abort()
    })

    app.on("before-quit", () => {
        for (const controller of controllers.values()) controller.abort()
        controllers.clear()
    })
}
