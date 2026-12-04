import intl from "react-intl-universal"
import { asc, eq } from "drizzle-orm"
import {
    AIChatMessage,
    AIRecord,
    AIRecordKind,
    AIViewConfig,
} from "../../schema-types"
import { database, aiRecordsTable } from "../db"
import type { RootState } from "../reducer"
import { AppThunk } from "../utils"
import {
    buildArticleTranslationMessages,
    buildAskMessages,
    buildSelectionTranslationMessages,
    buildSummaryMessages,
    htmlToPlainText,
    normalizeText,
} from "../ai"
import { toggleSettings } from "./app"

export type AIPendingStatus = "streaming" | "error" | "aborted"

export interface AIPending {
    requestId: string
    kind: AIRecordKind
    selection?: string
    question?: string
    content: string
    model: string
    messages: AIChatMessage[]
    status: AIPendingStatus
    error?: string
}

export class AIState {
    panelOpen = false
    itemId = null as number
    records = [] as AIRecord[]
    pending = null as AIPending
    quote = null as string
    config = null as AIViewConfig
    articleText = ""
    articleTextItemId = null as number
    error = null as string
}

export const AI_OPEN = "AI_OPEN"
export const AI_CLOSE = "AI_CLOSE"
export const AI_SWITCH_ITEM = "AI_SWITCH_ITEM"
export const AI_RECORDS = "AI_RECORDS"
export const AI_CONFIG = "AI_CONFIG"
export const AI_ARTICLE_TEXT = "AI_ARTICLE_TEXT"
export const AI_NOTICE = "AI_NOTICE"
export const AI_START = "AI_START"
export const AI_CHUNK = "AI_CHUNK"
export const AI_ERROR = "AI_ERROR"
export const AI_ABORTED = "AI_ABORTED"
export const AI_COMPLETE = "AI_COMPLETE"
export const AI_PERSIST_ERROR = "AI_PERSIST_ERROR"
export const AI_RECORD_DELETE = "AI_RECORD_DELETE"
export const AI_RECORDS_CLEARED = "AI_RECORDS_CLEARED"
export const AI_QUOTE = "AI_QUOTE"

interface OpenAction {
    type: typeof AI_OPEN
    itemId: number
}

interface CloseAction {
    type: typeof AI_CLOSE
}

interface SwitchItemAction {
    type: typeof AI_SWITCH_ITEM
    itemId: number
}

interface RecordsAction {
    type: typeof AI_RECORDS
    itemId: number
    records: AIRecord[]
}

interface ConfigAction {
    type: typeof AI_CONFIG
    config: AIViewConfig
}

interface ArticleTextAction {
    type: typeof AI_ARTICLE_TEXT
    itemId: number
    text: string
}

interface NoticeAction {
    type: typeof AI_NOTICE
    error: string
}

interface StartAction {
    type: typeof AI_START
    pending: AIPending
}

interface ChunkAction {
    type: typeof AI_CHUNK
    requestId: string
    delta: string
}

interface ErrorAction {
    type: typeof AI_ERROR
    requestId: string
    message: string
    aborted?: boolean
}

interface AbortedAction {
    type: typeof AI_ABORTED
    requestId: string
}

interface CompleteAction {
    type: typeof AI_COMPLETE
    requestId: string
    record: AIRecord
}

interface PersistErrorAction {
    type: typeof AI_PERSIST_ERROR
    requestId: string
    message: string
}

interface DeleteRecordAction {
    type: typeof AI_RECORD_DELETE
    id: number
}

interface RecordsClearedAction {
    type: typeof AI_RECORDS_CLEARED
}

interface QuoteAction {
    type: typeof AI_QUOTE
    quote: string
}

export type AIActionTypes =
    | OpenAction
    | CloseAction
    | SwitchItemAction
    | RecordsAction
    | ConfigAction
    | ArticleTextAction
    | NoticeAction
    | StartAction
    | ChunkAction
    | ErrorAction
    | AbortedAction
    | CompleteAction
    | PersistErrorAction
    | DeleteRecordAction
    | RecordsClearedAction
    | QuoteAction

function newRequestId(): string {
    const randomUUID = globalThis.crypto?.randomUUID
    if (randomUUID) return randomUUID.call(globalThis.crypto)
    return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function articleTextForItem(state: RootState, itemId: number): string {
    if (state.ai.articleTextItemId === itemId && state.ai.articleText)
        return state.ai.articleText
    const item = state.items[itemId]
    return item?.content ? htmlToPlainText(item.content) : ""
}

export function setAIArticleText(itemId: number, text: string): AIActionTypes {
    return {
        type: AI_ARTICLE_TEXT,
        itemId,
        text: normalizeText(text),
    }
}

export function switchAIItem(itemId: number): AppThunk {
    return (dispatch, getState) => {
        const pending = getState().ai.pending
        if (pending) window.ai.abort(pending.requestId)
        dispatch({ type: AI_SWITCH_ITEM, itemId })
    }
}

export function loadAIConfig(): AppThunk<Promise<AIViewConfig | null>> {
    return async dispatch => {
        try {
            const config = await window.ai.getConfig()
            dispatch({ type: AI_CONFIG, config })
            return config
        } catch (err) {
            dispatch({
                type: AI_NOTICE,
                error: err instanceof Error ? err.message : String(err),
            })
            return null
        }
    }
}

export function loadAIRecords(itemId: number): AppThunk<Promise<void>> {
    return async dispatch => {
        try {
            const records = (await database
                .select()
                .from(aiRecordsTable)
                .where(eq(aiRecordsTable.itemId, itemId))
                .orderBy(
                    asc(aiRecordsTable.createdAt),
                    asc(aiRecordsTable.id)
                )) as AIRecord[]
            dispatch({ type: AI_RECORDS, itemId, records })
        } catch (err) {
            console.error("Failed to load AI records:", err)
        }
    }
}

export function openAIPanel(itemId: number, quote?: string): AppThunk {
    return (dispatch, getState) => {
        const state = getState().ai
        if (state.pending && state.itemId !== itemId)
            window.ai.abort(state.pending.requestId)
        dispatch({ type: AI_OPEN, itemId })
        if (quote !== undefined) dispatch({ type: AI_QUOTE, quote })
        void dispatch(loadAIConfig())
        void dispatch(loadAIRecords(itemId))
    }
}

export function closeAIPanel(): AppThunk {
    return (dispatch, getState) => {
        const pending = getState().ai.pending
        if (pending && pending.status === "streaming")
            window.ai.abort(pending.requestId)
        dispatch({ type: AI_CLOSE })
    }
}

export function toggleAIPanel(itemId: number): AppThunk {
    return (dispatch, getState) => {
        const state = getState().ai
        if (state.panelOpen && state.itemId === itemId) dispatch(closeAIPanel())
        else dispatch(openAIPanel(itemId))
    }
}

export function setAIQuote(quote: string): AIActionTypes {
    return { type: AI_QUOTE, quote }
}

export function noticeAI(error: string): AIActionTypes {
    return { type: AI_NOTICE, error }
}

export function openAISettings(): AppThunk {
    return dispatch => {
        dispatch(toggleSettings(true, [], "ai"))
    }
}

function startAIRequest(
    kind: AIRecordKind,
    messages: AIChatMessage[],
    selection: string = null,
    question: string = null
): AppThunk<Promise<void>> {
    return async (dispatch, getState) => {
        let config = getState().ai.config
        if (!config) config = await dispatch(loadAIConfig())
        if (!config || !config.baseURL.trim() || !config.model.trim()) {
            dispatch({ type: AI_NOTICE, error: intl.get("ai.notConfigured") })
            return
        }
        const pending = getState().ai.pending
        if (pending && pending.status === "streaming")
            window.ai.abort(pending.requestId)

        const requestId = newRequestId()
        dispatch({
            type: AI_START,
            pending: {
                requestId,
                kind,
                selection,
                question,
                content: "",
                model: config.model,
                messages,
                status: "streaming",
            },
        })
        try {
            await window.ai.chat({ requestId, messages })
        } catch (err) {
            dispatch({
                type: AI_ERROR,
                requestId,
                message: err instanceof Error ? err.message : String(err),
            })
        }
    }
}

export function requestSummary(itemId: number): AppThunk<Promise<void>> {
    return async (dispatch, getState) => {
        const state = getState()
        const item = state.items[itemId]
        if (!item) return
        const text = articleTextForItem(state, itemId)
        dispatch(openAIPanel(itemId))
        if (!text) {
            dispatch(noticeAI(intl.get("ai.noArticle")))
            return
        }
        await dispatch(
            startAIRequest(
                AIRecordKind.Summary,
                buildSummaryMessages(state.app.locale, item.title, text)
            )
        )
    }
}

export function requestArticleTranslation(
    itemId: number
): AppThunk<Promise<void>> {
    return async (dispatch, getState) => {
        const state = getState()
        const item = state.items[itemId]
        if (!item) return
        const text = articleTextForItem(state, itemId)
        dispatch(openAIPanel(itemId))
        if (!text) {
            dispatch(noticeAI(intl.get("ai.noArticle")))
            return
        }
        await dispatch(
            startAIRequest(
                AIRecordKind.ArticleTranslation,
                buildArticleTranslationMessages(
                    state.app.locale,
                    item.title,
                    text
                )
            )
        )
    }
}

export function requestSelectionTranslation(
    itemId: number,
    selection: string
): AppThunk<Promise<void>> {
    return async (dispatch, getState) => {
        const state = getState()
        const item = state.items[itemId]
        const text = selection?.trim()
        if (!item || !text) return
        dispatch(openAIPanel(itemId))
        await dispatch(
            startAIRequest(
                AIRecordKind.SelectionTranslation,
                buildSelectionTranslationMessages(
                    state.app.locale,
                    item.title,
                    text
                ),
                text
            )
        )
    }
}

export function requestAsk(
    itemId: number,
    selection: string,
    question: string
): AppThunk<Promise<void>> {
    return async (dispatch, getState) => {
        const state = getState()
        const item = state.items[itemId]
        const selected = selection?.trim()
        const asked = question?.trim()
        if (!item || !selected || !asked) return
        dispatch(openAIPanel(itemId, selected))
        const text = articleTextForItem(state, itemId)
        if (!text) {
            dispatch(noticeAI(intl.get("ai.noArticle")))
            return
        }
        await dispatch(
            startAIRequest(
                AIRecordKind.Ask,
                buildAskMessages(
                    state.app.locale,
                    item.title,
                    text,
                    selected,
                    asked
                ),
                selected,
                asked
            )
        )
    }
}

export function retryAI(): AppThunk<Promise<void>> {
    return async (dispatch, getState) => {
        const pending = getState().ai.pending
        if (!pending || pending.status === "streaming" || !pending.messages)
            return
        await dispatch(
            startAIRequest(
                pending.kind,
                pending.messages,
                pending.selection,
                pending.question
            )
        )
    }
}

export function abortAI(): AppThunk {
    return (dispatch, getState) => {
        const pending = getState().ai.pending
        if (!pending || pending.status !== "streaming") return
        window.ai.abort(pending.requestId)
        dispatch({ type: AI_ABORTED, requestId: pending.requestId })
    }
}

export function finishAI(
    requestId: string,
    content: string
): AppThunk<Promise<void>> {
    return async (dispatch, getState) => {
        const state = getState()
        const pending = state.ai.pending
        if (
            !pending ||
            pending.requestId !== requestId ||
            pending.status !== "streaming"
        )
            return
        const values = {
            itemId: state.ai.itemId,
            kind: pending.kind,
            selection: pending.selection || null,
            question: pending.question || null,
            content: content || pending.content,
            model: pending.model,
            createdAt: new Date(),
        }
        try {
            const inserted = await database
                .insert(aiRecordsTable)
                .values(values)
                .returning()
            const record = (inserted[0] || values) as AIRecord
            dispatch({
                type: AI_COMPLETE,
                requestId,
                record: {
                    ...record,
                    createdAt: new Date(record.createdAt),
                },
            })
        } catch (err) {
            dispatch({
                type: AI_PERSIST_ERROR,
                requestId,
                message:
                    intl.get("ai.persistFailed") +
                    " " +
                    (err instanceof Error ? err.message : String(err)),
            })
        }
    }
}

export function handleAIStreamError(
    requestId: string,
    message: string,
    aborted = false
): AIActionTypes {
    if (aborted) return { type: AI_ABORTED, requestId }
    return { type: AI_ERROR, requestId, message }
}

export function deleteAIRecord(id: number): AppThunk<Promise<void>> {
    return async dispatch => {
        if (!Number.isSafeInteger(id) || id <= 0) return
        await database.delete(aiRecordsTable).where(eq(aiRecordsTable.id, id))
        dispatch({ type: AI_RECORD_DELETE, id })
    }
}

export function clearAIRecords(): AppThunk<Promise<void>> {
    return async dispatch => {
        await database.delete(aiRecordsTable)
        dispatch({ type: AI_RECORDS_CLEARED })
    }
}

export function aiReducer(
    state = new AIState(),
    action: AIActionTypes
): AIState {
    switch (action.type) {
        case AI_OPEN:
            return {
                ...state,
                panelOpen: true,
                itemId: action.itemId,
                error: null,
            }
        case AI_CLOSE:
            return {
                ...state,
                panelOpen: false,
                pending: null,
                quote: null,
                error: null,
                records: [],
            }
        case AI_SWITCH_ITEM:
            return {
                ...state,
                itemId: action.itemId,
                panelOpen: false,
                pending: null,
                quote: null,
                error: null,
                records: [],
                articleText: "",
                articleTextItemId: null,
            }
        case AI_RECORDS:
            if (state.itemId !== action.itemId) return state
            return { ...state, records: action.records }
        case AI_CONFIG:
            return { ...state, config: action.config }
        case AI_ARTICLE_TEXT:
            return {
                ...state,
                articleText: action.text,
                articleTextItemId: action.itemId,
            }
        case AI_NOTICE:
            return { ...state, error: action.error }
        case AI_START:
            return { ...state, pending: action.pending, error: null }
        case AI_CHUNK:
            if (
                !state.pending ||
                state.pending.requestId !== action.requestId ||
                state.pending.status !== "streaming"
            )
                return state
            return {
                ...state,
                pending: {
                    ...state.pending,
                    content: state.pending.content + action.delta,
                },
            }
        case AI_ERROR:
            if (
                !state.pending ||
                state.pending.requestId !== action.requestId ||
                state.pending.status !== "streaming"
            )
                return state
            return {
                ...state,
                pending: {
                    ...state.pending,
                    status: "error",
                    error: action.message,
                },
            }
        case AI_ABORTED:
            if (
                !state.pending ||
                state.pending.requestId !== action.requestId ||
                state.pending.status !== "streaming"
            )
                return state
            return {
                ...state,
                pending: {
                    ...state.pending,
                    status: "aborted",
                },
            }
        case AI_COMPLETE: {
            if (action.record.itemId !== state.itemId) return state
            const current =
                state.pending?.requestId === action.requestId
                    ? null
                    : state.pending
            const records = state.records.some(
                record => record.id === action.record.id
            )
                ? state.records
                : [...state.records, action.record]
            return {
                ...state,
                pending: current,
                records,
                error: current ? state.error : null,
            }
        }
        case AI_PERSIST_ERROR:
            if (!state.pending || state.pending.requestId !== action.requestId)
                return state
            return {
                ...state,
                pending: {
                    ...state.pending,
                    status: "error",
                    error: action.message,
                },
            }
        case AI_RECORD_DELETE:
            return {
                ...state,
                records: state.records.filter(
                    record => record.id !== action.id
                ),
            }
        case AI_RECORDS_CLEARED:
            return { ...state, records: [] }
        case AI_QUOTE:
            return { ...state, quote: action.quote || null }
        default:
            return state
    }
}
