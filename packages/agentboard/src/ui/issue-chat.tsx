import { MessageSquare } from "lucide-react"
import type { MouseEvent } from "react"
import { ActionButton } from "../components/ui/button"
import { extensions } from "./bridge"

export function IssueChat(props: {
  className: "card-chat" | "list-chat" | "graph-node-chat"
  title: string
  busy: boolean
  onClick: (event: MouseEvent<HTMLButtonElement>) => void
}) {
  const draft = !extensions.message
  return (
    <ActionButton
      className={props.className}
      variant="ghost"
      size={props.className === "list-chat" ? "icon-lg" : "sm"}
      disabled={props.busy}
      aria-label={draft ? `Prepare chat draft for ${props.title}` : `Discuss ${props.title} in a new chat`}
      title={
        draft
          ? "Prepare a discussion draft to paste into chat"
          : "Discuss this issue in a new ChatGPT chat. Status stays unchanged."
      }
      onPointerDown={(event) => event.stopPropagation()}
      onClick={props.onClick}
    >
      <MessageSquare />
      {props.className !== "list-chat" && (draft ? "Draft" : "Chat")}
    </ActionButton>
  )
}
