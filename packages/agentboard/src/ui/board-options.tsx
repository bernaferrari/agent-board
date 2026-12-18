import "./board-options.css"
import { useState } from "react"
import { Popover } from "@base-ui/react/popover"
import { Ellipsis, RefreshCw } from "lucide-react"
import { ActionButton } from "../components/ui/button"
import { CheckField, Picker } from "./controls"
import { HostPopoverPositioner } from "./host-layout"

export function BoardOptions(props: {
  sort: string
  onSort: (value: string) => void
  previews: boolean
  onPreviews: (value: boolean) => void
  view: "board" | "list" | "graph"
  disabled: boolean
  onRefresh: () => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        render={
          <ActionButton
            variant="ghost"
            size="icon-lg"
            className="board-help"
            aria-label="View options"
            title="View options"
          >
            <Ellipsis />
          </ActionButton>
        }
      />
      <Popover.Portal>
        <HostPopoverPositioner sideOffset={8} align="end" className="popover-positioner">
          <Popover.Popup className="board-options">
            <h2>View options</h2>
            <div className="board-sort">
              <label htmlFor="board-sort">Sort by</label>
              <Picker
                id="board-sort"
                value={props.sort}
                disabled={props.disabled}
                options={[
                  { value: "manual", label: "Manual order" },
                  { value: "priority", label: "Priority" },
                  { value: "updated", label: "Last updated" },
                  { value: "title", label: "Title" },
                ]}
                onChange={(option) => props.onSort(option.value)}
              />
            </div>
            {props.view === "board" && (
              <CheckField
                className="board-preview-toggle"
                checked={props.previews}
                onCheckedChange={props.onPreviews}
                label="Description previews"
              />
            )}
            <div className="board-options-actions">
              <ActionButton
                variant="ghost"
                size="lg"
                disabled={props.disabled}
                onClick={() => {
                  setOpen(false)
                  props.onRefresh()
                }}
              >
                <RefreshCw /> Refresh board
              </ActionButton>
            </div>
            <div className="board-shortcuts" aria-label="Keyboard shortcuts">
              <span>
                New issue <kbd>N</kbd>
              </span>
              <span>
                Search <kbd>/</kbd>
              </span>
              {props.view !== "graph" && (
                <span>
                  Browse issues <kbd>{props.view === "board" ? "← ↑ ↓ →" : "↑ ↓"}</kbd>
                </span>
              )}
            </div>
          </Popover.Popup>
        </HostPopoverPositioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
