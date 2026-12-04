import * as React from "react"
import { useEffect, useState } from "react"
import intl from "react-intl-universal"
import {
    Button,
    Field,
    Input,
    Spinner,
    tokens,
} from "@fluentui/react-components"
import { makeStyles, mergeClasses } from "@griffel/react"
import { useAppDispatch } from "../../scripts/reducer"
import { clearAIRecords, loadAIConfig } from "../../scripts/models/ai"
import { DangerButton } from "../utils/DangerButton"

const useStyles = makeStyles({
    root: {
        display: "flex",
        flexDirection: "column",
        gap: "16px",
        maxWidth: "560px",
    },
    row: {
        display: "flex",
        gap: "8px",
        alignItems: "flex-end",
    },
    grow: {
        flexGrow: 1,
        minWidth: 0,
    },
    actions: {
        display: "flex",
        gap: "8px",
        alignItems: "center",
    },
    hint: {
        color: tokens.colorNeutralForeground3,
        fontSize: tokens.fontSizeBase200,
    },
    status: {
        padding: "8px 10px",
        borderRadius: tokens.borderRadiusMedium,
        whiteSpace: "pre-wrap",
        overflowWrap: "anywhere",
        fontSize: tokens.fontSizeBase200,
    },
    success: {
        backgroundColor: tokens.colorStatusSuccessBackground1,
        color: tokens.colorStatusSuccessForeground1,
    },
    failure: {
        backgroundColor: tokens.colorStatusDangerBackground1,
        color: tokens.colorStatusDangerForeground1,
    },
    dangerZone: {
        borderTop: `1px solid ${tokens.colorNeutralStroke2}`,
        paddingTop: "12px",
        display: "flex",
        flexDirection: "column",
        gap: "8px",
    },
})

function validateEndpoint(value: string): string {
    try {
        const url = new URL(value.trim())
        if (url.protocol !== "http:" && url.protocol !== "https:")
            return intl.get("aiSettings.invalidUrl")
    } catch {
        return intl.get("aiSettings.invalidUrl")
    }
    return ""
}

export default function AITab() {
    const classes = useStyles()
    const dispatch = useAppDispatch()
    const [loading, setLoading] = useState(true)
    const [baseURL, setBaseURL] = useState("")
    const [model, setModel] = useState("")
    const [apiKey, setAPIKey] = useState("")
    const [hasKey, setHasKey] = useState(false)
    const [saving, setSaving] = useState(false)
    const [testing, setTesting] = useState(false)
    const [status, setStatus] = useState<{
        ok: boolean
        message: string
    }>(null)

    useEffect(() => {
        let active = true
        window.ai
            .getConfig()
            .then(config => {
                if (!active) return
                setBaseURL(config.baseURL)
                setModel(config.model)
                setHasKey(config.hasKey)
                setLoading(false)
            })
            .catch(err => {
                if (!active) return
                setStatus({ ok: false, message: String(err) })
                setLoading(false)
            })
        return () => {
            active = false
        }
    }, [])

    const validate = () => {
        const endpointError = validateEndpoint(baseURL)
        if (endpointError) return endpointError
        if (!model.trim()) return intl.get("aiSettings.emptyModel")
        return ""
    }

    const save = async (): Promise<boolean> => {
        const error = validate()
        if (error) {
            setStatus({ ok: false, message: error })
            return false
        }
        setSaving(true)
        try {
            const config = await window.ai.setConfig({
                baseURL: baseURL.trim(),
                model: model.trim(),
                ...(apiKey ? { apiKey } : {}),
            })
            setHasKey(config.hasKey)
            setAPIKey("")
            void dispatch(loadAIConfig())
            setStatus({ ok: true, message: intl.get("aiSettings.saved") })
            return true
        } catch (err) {
            setStatus({
                ok: false,
                message: err instanceof Error ? err.message : String(err),
            })
            return false
        } finally {
            setSaving(false)
        }
    }

    const test = async () => {
        const saved = await save()
        if (!saved) return
        setTesting(true)
        try {
            const result = await window.ai.test()
            setStatus({
                ok: result.ok,
                message: result.ok
                    ? `${intl.get("aiSettings.testSuccess")} ${result.message}`
                    : `${intl.get("aiSettings.testFailed")}: ${result.message}`,
            })
        } catch (err) {
            setStatus({
                ok: false,
                message:
                    intl.get("aiSettings.testFailed") +
                    ": " +
                    (err instanceof Error ? err.message : String(err)),
            })
        } finally {
            setTesting(false)
        }
    }

    const clearKey = async () => {
        setSaving(true)
        try {
            const config = await window.ai.setConfig({
                baseURL: baseURL.trim(),
                model: model.trim(),
                apiKey: "",
            })
            setAPIKey("")
            setHasKey(config.hasKey)
            void dispatch(loadAIConfig())
            setStatus({ ok: true, message: intl.get("aiSettings.keyCleared") })
        } catch (err) {
            setStatus({
                ok: false,
                message: err instanceof Error ? err.message : String(err),
            })
        } finally {
            setSaving(false)
        }
    }

    const clearRecords = async () => {
        try {
            await dispatch(clearAIRecords())
            setStatus({
                ok: true,
                message: intl.get("aiSettings.recordsCleared"),
            })
        } catch (err) {
            setStatus({
                ok: false,
                message: err instanceof Error ? err.message : String(err),
            })
        }
    }

    if (loading)
        return (
            <div className="tab-body">
                <Spinner label={intl.get("ai.loading")} size="tiny" />
            </div>
        )

    return (
        <div className={mergeClasses("tab-body", classes.root)}>
            <Field
                label={intl.get("aiSettings.baseUrl")}
                hint={intl.get("aiSettings.baseUrlHint")}>
                <Input
                    value={baseURL}
                    placeholder="https://api.openai.com/v1"
                    onChange={(_, data) => setBaseURL(data.value)}
                />
            </Field>

            <Field label={intl.get("aiSettings.apiKey")}>
                <div className={classes.row}>
                    <Input
                        className={classes.grow}
                        type="password"
                        value={apiKey}
                        placeholder={
                            hasKey
                                ? intl.get("aiSettings.apiKeySaved")
                                : intl.get("aiSettings.apiKeyPlaceholder")
                        }
                        onChange={(_, data) => setAPIKey(data.value)}
                    />
                    {hasKey && (
                        <Button
                            appearance="subtle"
                            disabled={saving}
                            onClick={() => void clearKey()}>
                            {intl.get("aiSettings.clearKey")}
                        </Button>
                    )}
                </div>
            </Field>

            <Field
                label={intl.get("aiSettings.model")}
                hint={intl.get("aiSettings.modelHint")}>
                <Input
                    value={model}
                    placeholder={intl.get("aiSettings.modelPlaceholder")}
                    onChange={(_, data) => setModel(data.value)}
                />
            </Field>

            <div className={classes.actions}>
                <Button
                    appearance="primary"
                    disabled={saving || testing}
                    onClick={() => void save()}>
                    {intl.get("aiSettings.save")}
                </Button>
                <Button
                    disabled={saving || testing}
                    icon={testing ? <Spinner size="extra-tiny" /> : undefined}
                    onClick={() => void test()}>
                    {intl.get("aiSettings.test")}
                </Button>
            </div>

            {status && (
                <div
                    className={mergeClasses(
                        classes.status,
                        status.ok ? classes.success : classes.failure
                    )}>
                    {status.message}
                </div>
            )}

            <div className={classes.hint}>{intl.get("aiSettings.privacy")}</div>

            <div className={classes.dangerZone}>
                <div className={classes.hint}>
                    {intl.get("aiSettings.recordsHint")}
                </div>
                <DangerButton
                    text={intl.get("aiSettings.clearRecords")}
                    onClick={() => void clearRecords()}
                />
            </div>
        </div>
    )
}
