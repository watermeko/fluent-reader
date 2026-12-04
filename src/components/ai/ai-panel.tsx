import * as React from "react"
import { useEffect, useRef, useState } from "react"
import intl from "react-intl-universal"
import { Icon } from "@fluentui/react"
import { Button, Spinner, Textarea, tokens } from "@fluentui/react-components"
import { makeStyles } from "@griffel/react"
import {
    AI_PANEL_MAX_WIDTH,
    AI_PANEL_MIN_WIDTH,
    AIRecord,
    AIRecordKind,
} from "../../schema-types"
import { useAppDispatch, useAppSelector } from "../../scripts/reducer"
import {
    abortAI,
    AIPending,
    closeAIPanel,
    deleteAIRecord,
    openAISettings,
    requestArticleTranslation,
    requestAsk,
    requestSummary,
    retryAI,
    setAIQuote,
} from "../../scripts/models/ai"
import { useResizableWidth } from "../utils/hooks/useResizableWidth"
import { ResizeHandle } from "../utils/ResizeHandle"
import { Markdown } from "./markdown"

const useStyles = makeStyles({
    panel: {
        display: "flex",
        flexDirection: "column",
        height: "100%",
        flexShrink: 0,
        minWidth: 0,
        position: "relative",
        backgroundColor: tokens.colorNeutralBackground1,
        borderLeft: `1px solid ${tokens.colorNeutralStroke2}`,
        boxSizing: "border-box",
    },
    handle: {
        left: "-4px",
    },
    header: {
        display: "flex",
        alignItems: "center",
        gap: "6px",
        padding: "6px 8px 6px 12px",
        minHeight: "36px",
        boxSizing: "border-box",
        borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
    },
    headerIcon: {
        fontSize: "16px",
        color: tokens.colorBrandForeground1,
    },
    title: {
        fontWeight: tokens.fontWeightSemibold,
        whiteSpace: "nowrap",
    },
    model: {
        color: tokens.colorNeutralForeground3,
        fontSize: tokens.fontSizeBase200,
        maxWidth: "100px",
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
    },
    spacer: {
        flexGrow: 1,
    },
    list: {
        flexGrow: 1,
        minHeight: 0,
        overflowY: "auto",
        padding: "10px 12px 16px",
        display: "flex",
        flexDirection: "column",
        gap: "10px",
    },
    webpageHint: {
        padding: "6px 12px",
        color: tokens.colorNeutralForeground3,
        fontSize: tokens.fontSizeBase200,
        borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
    },
    notice: {
        margin: "0 12px 8px",
        padding: "6px 8px",
        color: tokens.colorStatusDangerForeground1,
        backgroundColor: tokens.colorStatusDangerBackground1,
        borderRadius: tokens.borderRadiusMedium,
        fontSize: tokens.fontSizeBase200,
    },
    card: {
        border: `1px solid ${tokens.colorNeutralStroke2}`,
        borderRadius: tokens.borderRadiusLarge,
        padding: "8px 10px 10px",
        backgroundColor: tokens.colorNeutralBackground2,
        userSelect: "text",
    },
    cardHeader: {
        display: "flex",
        alignItems: "center",
        gap: "8px",
        minHeight: "24px",
    },
    cardKind: {
        fontSize: tokens.fontSizeBase200,
        fontWeight: tokens.fontWeightSemibold,
        color: tokens.colorNeutralForeground2,
    },
    cardTime: {
        fontSize: tokens.fontSizeBase100,
        color: tokens.colorNeutralForeground4,
        marginRight: "auto",
    },
    cardActions: {
        display: "flex",
        gap: "2px",
    },
    quote: {
        margin: "6px 0 0",
        padding: "6px 8px",
        borderLeft: `3px solid ${tokens.colorBrandStroke1}`,
        backgroundColor: tokens.colorNeutralBackground3,
        color: tokens.colorNeutralForeground2,
        fontSize: tokens.fontSizeBase200,
        whiteSpace: "pre-wrap",
        maxHeight: "150px",
        overflowY: "auto",
    },
    question: {
        marginTop: "6px",
        fontWeight: tokens.fontWeightSemibold,
        whiteSpace: "pre-wrap",
        overflowWrap: "anywhere",
    },
    answer: {
        marginTop: "6px",
        overflowWrap: "anywhere",
    },
    statusLine: {
        marginTop: "6px",
        display: "flex",
        alignItems: "center",
        gap: "6px",
        color: tokens.colorNeutralForeground3,
        fontSize: tokens.fontSizeBase200,
    },
    cardError: {
        marginTop: "6px",
        color: tokens.colorStatusDangerForeground1,
        fontSize: tokens.fontSizeBase200,
        whiteSpace: "pre-wrap",
        overflowWrap: "anywhere",
    },
    cardFooter: {
        marginTop: "8px",
        display: "flex",
        justifyContent: "flex-end",
    },
    empty: {
        margin: "auto",
        padding: "24px 8px",
        textAlign: "center",
        color: tokens.colorNeutralForeground3,
        fontSize: tokens.fontSizeBase300,
        lineHeight: "1.6",
    },
    setup: {
        margin: "auto",
        padding: "24px 12px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "10px",
        textAlign: "center",
    },
    setupIcon: {
        fontSize: "30px",
        color: tokens.colorBrandForeground1,
    },
    setupTitle: {
        fontWeight: tokens.fontWeightSemibold,
    },
    setupHint: {
        color: tokens.colorNeutralForeground3,
        fontSize: tokens.fontSizeBase200,
        lineHeight: "1.5",
    },
    composer: {
        borderTop: `1px solid ${tokens.colorNeutralStroke2}`,
        padding: "8px 12px 12px",
        display: "flex",
        flexDirection: "column",
        gap: "6px",
    },
    composerQuote: {
        display: "flex",
        alignItems: "flex-start",
        gap: "4px",
        padding: "4px 6px",
        backgroundColor: tokens.colorNeutralBackground3,
        borderRadius: tokens.borderRadiusMedium,
    },
    composerQuoteText: {
        flexGrow: 1,
        minWidth: 0,
        maxHeight: "72px",
        overflowY: "auto",
        whiteSpace: "pre-wrap",
        fontSize: tokens.fontSizeBase200,
        color: tokens.colorNeutralForeground2,
    },
    composerActions: {
        display: "flex",
        justifyContent: "flex-end",
    },
    loading: {
        margin: "auto",
    },
})

const KIND_LABELS: Record<AIRecordKind, string> = {
    [AIRecordKind.Summary]: "ai.summaryCard",
    [AIRecordKind.ArticleTranslation]: "ai.articleTranslationCard",
    [AIRecordKind.SelectionTranslation]: "ai.selectionTranslationCard",
    [AIRecordKind.Ask]: "ai.askCard",
}

function kindLabel(kind: AIRecordKind) {
    return intl.get(KIND_LABELS[kind] || "ai.summaryCard")
}

function formatTime(date: Date, locale: string) {
    return date.toLocaleString(locale, {
        hour12: !locale.startsWith("zh"),
    })
}

type AIPanelProps = Readonly<{
    itemId: number
    maxWidth: number
    webpage?: boolean
}>

export function AIPanel({ itemId, maxWidth, webpage = false }: AIPanelProps) {
    const classes = useStyles()
    const dispatch = useAppDispatch()
    const ai = useAppSelector(state => state.ai)
    const locale = useAppSelector(state => state.app.locale)
    const [question, setQuestion] = useState("")
    const listRef = useRef<HTMLDivElement>(null)
    const stickToBottom = useRef(true)
    const pendingContent = ai.pending?.content

    const { handleProps } = useResizableWidth({
        getWidth: window.settings.getAIPanelWidth,
        saveWidth: window.settings.setAIPanelWidth,
        minWidth: AI_PANEL_MIN_WIDTH,
        maxWidth: Math.max(
            AI_PANEL_MIN_WIDTH,
            Math.min(AI_PANEL_MAX_WIDTH, maxWidth)
        ),
    })

    useEffect(() => {
        stickToBottom.current = true
    }, [ai.pending?.requestId])

    useEffect(() => {
        const node = listRef.current
        if (node && stickToBottom.current) node.scrollTop = node.scrollHeight
    }, [ai.records.length, pendingContent, ai.pending?.status])

    const onScroll = () => {
        const node = listRef.current
        if (!node) return
        stickToBottom.current =
            node.scrollHeight - node.scrollTop - node.clientHeight < 48
    }

    const copy = (content: string) => {
        if (content) window.utils.writeClipboard(content)
    }

    const send = () => {
        const asked = question.trim()
        if (!asked || !ai.quote) return
        setQuestion("")
        void dispatch(requestAsk(itemId, ai.quote, asked))
    }

    const setup = ai.config && (!ai.config.baseURL || !ai.config.model)
    const timeline = ai.records.length > 0 || ai.pending

    const renderPending = (pending: AIPending) => {
        const error =
            pending.status === "aborted"
                ? intl.get("ai.aborted")
                : pending.error
        return (
            <div className={classes.card} key={pending.requestId}>
                <div className={classes.cardHeader}>
                    <span className={classes.cardKind}>
                        {kindLabel(pending.kind)}
                    </span>
                    <span className={classes.cardTime} />
                    <div className={classes.cardActions}>
                        {pending.content && (
                            <Button
                                size="small"
                                appearance="subtle"
                                title={intl.get("ai.copy")}
                                aria-label={intl.get("ai.copy")}
                                icon={<Icon iconName="Copy" />}
                                onClick={() => copy(pending.content)}
                            />
                        )}
                    </div>
                </div>
                {pending.selection && (
                    <blockquote className={classes.quote}>
                        {pending.selection}
                    </blockquote>
                )}
                {pending.question && (
                    <div className={classes.question}>{pending.question}</div>
                )}
                {pending.content ? (
                    <div className={classes.answer}>
                        <Markdown text={pending.content} />
                    </div>
                ) : (
                    pending.status === "streaming" && (
                        <div className={classes.statusLine}>
                            <Spinner size="extra-tiny" />
                            {intl.get("ai.thinking")}
                        </div>
                    )
                )}
                {pending.status === "streaming" && (
                    <div className={classes.cardFooter}>
                        <Button
                            size="small"
                            appearance="subtle"
                            onClick={() => dispatch(abortAI())}>
                            {intl.get("ai.stop")}
                        </Button>
                    </div>
                )}
                {error && <div className={classes.cardError}>{error}</div>}
                {(pending.status === "error" ||
                    pending.status === "aborted") && (
                    <div className={classes.cardFooter}>
                        <Button
                            size="small"
                            appearance="subtle"
                            onClick={() => void dispatch(retryAI())}>
                            {intl.get("ai.retry")}
                        </Button>
                    </div>
                )}
            </div>
        )
    }

    const renderRecord = (record: AIRecord) => (
        <div className={classes.card} key={record.id}>
            <div className={classes.cardHeader}>
                <span className={classes.cardKind}>
                    {kindLabel(record.kind)}
                </span>
                <span className={classes.cardTime}>
                    {formatTime(record.createdAt, locale)}
                </span>
                <div className={classes.cardActions}>
                    <Button
                        size="small"
                        appearance="subtle"
                        title={intl.get("ai.copy")}
                        aria-label={intl.get("ai.copy")}
                        icon={<Icon iconName="Copy" />}
                        onClick={() => copy(record.content)}
                    />
                    {record.id > 0 && (
                        <Button
                            size="small"
                            appearance="subtle"
                            title={intl.get("ai.delete")}
                            aria-label={intl.get("ai.delete")}
                            icon={<Icon iconName="Delete" />}
                            onClick={() =>
                                void dispatch(deleteAIRecord(record.id))
                            }
                        />
                    )}
                </div>
            </div>
            {record.selection && (
                <blockquote className={classes.quote}>
                    {record.selection}
                </blockquote>
            )}
            {record.question && (
                <div className={classes.question}>{record.question}</div>
            )}
            <div className={classes.answer}>
                <Markdown text={record.content} />
            </div>
        </div>
    )

    return (
        <div
            className={classes.panel}
            style={{ width: handleProps.width }}
            role="complementary"
            aria-label={intl.get("ai.panelTitle")}>
            <ResizeHandle
                label={intl.get("ai.resize")}
                multiplier={-1}
                {...handleProps}
                styleClass={classes.handle}
            />
            <div className={classes.header}>
                <Icon iconName="Robot" className={classes.headerIcon} />
                <span className={classes.title}>
                    {intl.get("ai.panelTitle")}
                </span>
                {ai.config?.model && (
                    <span className={classes.model}>{ai.config.model}</span>
                )}
                <span className={classes.spacer} />
                <Button
                    size="small"
                    appearance="subtle"
                    title={intl.get("ai.summary")}
                    aria-label={intl.get("ai.summary")}
                    icon={<Icon iconName="Lightbulb" />}
                    onClick={() => void dispatch(requestSummary(itemId))}
                />
                <Button
                    size="small"
                    appearance="subtle"
                    title={intl.get("ai.translateArticle")}
                    aria-label={intl.get("ai.translateArticle")}
                    icon={<Icon iconName="Translate" />}
                    onClick={() =>
                        void dispatch(requestArticleTranslation(itemId))
                    }
                />
                <Button
                    size="small"
                    appearance="subtle"
                    title={intl.get("close")}
                    aria-label={intl.get("close")}
                    icon={<Icon iconName="Cancel" />}
                    onClick={() => dispatch(closeAIPanel())}
                />
            </div>
            {webpage && (
                <div className={classes.webpageHint}>
                    {intl.get("ai.webpageHint")}
                </div>
            )}
            {ai.error && <div className={classes.notice}>{ai.error}</div>}
            <div className={classes.list} ref={listRef} onScroll={onScroll}>
                {!ai.config ? (
                    <Spinner
                        className={classes.loading}
                        label={intl.get("ai.loading")}
                        size="tiny"
                    />
                ) : setup ? (
                    <div className={classes.setup}>
                        <Icon iconName="Robot" className={classes.setupIcon} />
                        <span className={classes.setupTitle}>
                            {intl.get("ai.setupTitle")}
                        </span>
                        <span className={classes.setupHint}>
                            {intl.get("ai.setupHint")}
                        </span>
                        <Button
                            appearance="primary"
                            onClick={() => dispatch(openAISettings())}>
                            {intl.get("ai.openSettings")}
                        </Button>
                    </div>
                ) : (
                    <>
                        {ai.records.map(renderRecord)}
                        {ai.pending && renderPending(ai.pending)}
                        {!timeline && (
                            <div className={classes.empty}>
                                {intl.get("ai.empty")}
                            </div>
                        )}
                    </>
                )}
            </div>
            {ai.quote && !setup && (
                <div className={classes.composer}>
                    <div className={classes.composerQuote}>
                        <span className={classes.composerQuoteText}>
                            {ai.quote}
                        </span>
                        <Button
                            size="small"
                            appearance="subtle"
                            title={intl.get("ai.clearQuote")}
                            aria-label={intl.get("ai.clearQuote")}
                            icon={<Icon iconName="Cancel" />}
                            onClick={() => dispatch(setAIQuote(null))}
                        />
                    </div>
                    <Textarea
                        value={question}
                        resize="vertical"
                        rows={2}
                        placeholder={intl.get("ai.inputPlaceholder")}
                        onChange={(_, data) => setQuestion(data.value)}
                        onKeyDown={event => {
                            if (
                                event.key === "Enter" &&
                                (event.ctrlKey || event.metaKey)
                            ) {
                                event.preventDefault()
                                send()
                            }
                        }}
                    />
                    <div className={classes.composerActions}>
                        <Button
                            size="small"
                            appearance="primary"
                            disabled={!question.trim()}
                            onClick={send}>
                            {intl.get("ai.send")}
                        </Button>
                    </div>
                </div>
            )}
        </div>
    )
}
