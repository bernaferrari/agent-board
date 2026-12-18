import "./issue-delete.css"
import { useRef } from "react"
import { AlertDialog } from "@base-ui/react/alert-dialog"
import { Trash2 } from "lucide-react"
import { ActionButton } from "../components/ui/button"
import { Feedback } from "./modal"

export function DeleteIssueDialog(props: {
  issueID: string
  title: string
  project: string
  relationships: number
  busy: boolean
  error: string
  onCancel: () => void
  onDelete: () => void
}) {
  const cancel = useRef<HTMLButtonElement>(null)
  return (
    <AlertDialog.Root
      open
      onOpenChange={(open, details) => {
        if (props.busy) return details.cancel()
        if (!open) props.onCancel()
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="modal-overlay issue-delete-overlay" />
        <AlertDialog.Popup className="modal issue-delete-dialog" initialFocus={cancel}>
          <div className="issue-delete-content">
            <AlertDialog.Title>Delete issue?</AlertDialog.Title>
            <div className="issue-delete-identity">
              <strong>{props.title}</strong>
              <span>
                {props.issueID} · {props.project}
              </span>
            </div>
            <AlertDialog.Description>
              This permanently deletes the issue, its notes and reported activity. You cannot undo it.
              {props.relationships > 0 &&
                ` Its ${props.relationships === 1 ? "relationship" : `${props.relationships} relationships`} with other issues will be removed. Those issues will be kept.`}
            </AlertDialog.Description>
            <Feedback error={props.error} />
          </div>
          <div className="issue-delete-buttons">
            <ActionButton ref={cancel} variant="outline" size="lg" disabled={props.busy} onClick={props.onCancel}>
              Cancel
            </ActionButton>
            <ActionButton
              className="confirm-delete"
              variant="destructive"
              size="lg"
              disabled={props.busy}
              aria-busy={props.busy}
              onClick={props.onDelete}
            >
              <Trash2 /> {props.busy ? "Deleting…" : "Delete issue"}
            </ActionButton>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
