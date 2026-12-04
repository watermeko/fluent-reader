import { ipcRenderer } from "electron"
import {
    AIChatChunk,
    AIChatDone,
    AIChatError,
    AIChatRequest,
    AIConfig,
    AIConnectionTestResult,
    AIViewConfig,
} from "../schema-types"

const aiBridge = {
    getConfig: (): Promise<AIViewConfig> => {
        return ipcRenderer.invoke("ai:get-config")
    },
    setConfig: (config: Partial<AIConfig>): Promise<AIViewConfig> => {
        return ipcRenderer.invoke("ai:set-config", config)
    },
    test: (): Promise<AIConnectionTestResult> => {
        return ipcRenderer.invoke("ai:test")
    },
    chat: (request: AIChatRequest): Promise<boolean> => {
        return ipcRenderer.invoke("ai:chat", request)
    },
    abort: (requestId: string) => {
        ipcRenderer.send("ai:abort", requestId)
    },
    onChunk: (callback: (chunk: AIChatChunk) => void) => {
        const listener = (_: unknown, chunk: AIChatChunk) => callback(chunk)
        ipcRenderer.on("ai:chunk", listener)
        return () => ipcRenderer.removeListener("ai:chunk", listener)
    },
    onDone: (callback: (done: AIChatDone) => void) => {
        const listener = (_: unknown, done: AIChatDone) => callback(done)
        ipcRenderer.on("ai:done", listener)
        return () => ipcRenderer.removeListener("ai:done", listener)
    },
    onError: (callback: (error: AIChatError) => void) => {
        const listener = (_: unknown, error: AIChatError) => callback(error)
        ipcRenderer.on("ai:error", listener)
        return () => ipcRenderer.removeListener("ai:error", listener)
    },
}

declare global {
    interface Window {
        ai: typeof aiBridge
    }
    var ai: typeof aiBridge
}

export default aiBridge
