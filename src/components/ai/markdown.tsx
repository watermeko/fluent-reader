import * as React from "react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import remarkBreaks from "remark-breaks"
import { makeStyles } from "@griffel/react"
import { tokens } from "@fluentui/react-components"

const useStyles = makeStyles({
    root: {
        "fontSize": tokens.fontSizeBase300,
        "lineHeight": "1.65",
        "overflowWrap": "anywhere",
        "userSelect": "text",
        "& > :first-child": { marginTop: 0 },
        "& > :last-child": { marginBottom: 0 },
        "& p": { margin: "0.5em 0" },
        "& h1, & h2, & h3, & h4, & h5, & h6": {
            color: tokens.colorBrandForeground1,
            fontWeight: tokens.fontWeightSemibold,
            lineHeight: 1.3,
            margin: "0.9em 0 0.45em",
        },
        "& h1": {
            fontSize: "1.35em",
            borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
            paddingBottom: "0.2em",
        },
        "& h2": {
            fontSize: "1.2em",
            borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
            paddingBottom: "0.15em",
        },
        "& h3": { fontSize: "1.08em" },
        "& strong": {
            fontWeight: tokens.fontWeightBold,
            color: tokens.colorNeutralForeground1,
        },
        "& em": { color: tokens.colorNeutralForeground2 },
        "& del": { color: tokens.colorNeutralForeground4 },
        "& a": {
            "color": tokens.colorBrandForegroundLink,
            "textDecoration": "underline",
            ":hover": {
                color: tokens.colorBrandForegroundLinkHover,
            },
        },
        "& ul, & ol": {
            paddingLeft: "1.4em",
            margin: "0.5em 0",
        },
        "& li": { margin: "0.2em 0" },
        "& li > p": { margin: "0.2em 0" },
        "& blockquote": {
            margin: "0.6em 0",
            padding: "0.3em 0.8em",
            borderLeft: `3px solid ${tokens.colorBrandStroke1}`,
            color: tokens.colorNeutralForeground2,
            backgroundColor: tokens.colorNeutralBackground2,
            borderRadius: "0 4px 4px 0",
        },
        "& blockquote p": { margin: "0.3em 0" },
        "& code": {
            fontFamily:
                "'Cascadia Code', Consolas, 'SFMono-Regular', Menlo, monospace",
            fontSize: "0.92em",
            backgroundColor: tokens.colorNeutralBackground3,
            color: tokens.colorPaletteRedForeground2,
            padding: "0.1em 0.35em",
            borderRadius: "4px",
        },
        "& pre": {
            margin: "0.6em 0",
            padding: "10px 12px",
            borderRadius: "6px",
            overflowX: "auto",
            backgroundColor: "#282c34",
            color: "#abb2bf",
        },
        "& pre code": {
            backgroundColor: "transparent",
            color: "inherit",
            padding: 0,
            fontSize: "0.875em",
            whiteSpace: "pre",
        },
        "& hr": {
            border: "none",
            borderTop: `1px solid ${tokens.colorNeutralStroke2}`,
            margin: "1em 0",
        },
        "& table": {
            borderCollapse: "collapse",
            display: "block",
            overflowX: "auto",
            margin: "0.6em 0",
        },
        "& th, & td": {
            border: `1px solid ${tokens.colorNeutralStroke2}`,
            padding: "4px 8px",
            textAlign: "left",
        },
        "& th": {
            backgroundColor: tokens.colorNeutralBackground3,
            fontWeight: tokens.fontWeightSemibold,
        },
        "& img": {
            maxWidth: "100%",
            borderRadius: "4px",
        },
        "& input[type=checkbox]": {
            marginRight: "4px",
        },
    },
})

export function Markdown({ text }: Readonly<{ text: string }>) {
    const classes = useStyles()
    return (
        <div
            className={classes.root}
            onClick={event => {
                const anchor = (event.target as HTMLElement).closest("a")
                if (!anchor) return
                event.preventDefault()
                const href = anchor.getAttribute("href")
                if (href) window.utils.openExternal(href)
            }}>
            <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]}>
                {text}
            </ReactMarkdown>
        </div>
    )
}
