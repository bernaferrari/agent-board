import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { app } from "./bridge"

// Keep the issue reader small: the SDK's Markdown renderer bundles language highlighters.
export function RichText(props: { children: string }) {
  return (
    <div className="issue-markdown">
      <ReactMarkdown
        skipHtml
        disallowedElements={["img"]}
        remarkPlugins={[remarkGfm]}
        components={{
          a: (props) =>
            !props.href || !/^(https?:\/\/|mailto:)/i.test(props.href) || !URL.canParse(props.href) ? (
              <>{props.children}</>
            ) : (
              <a
                href={props.href}
                title={props.href}
                onClick={(event) => {
                  event.preventDefault()
                  if (props.href) void app.openLink({ url: props.href }).catch(() => undefined)
                }}
              >
                {props.children}
              </a>
            ),
        }}
      >
        {props.children}
      </ReactMarkdown>
    </div>
  )
}
