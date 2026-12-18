import { useLayoutEffect, useRef, useState } from "react"
import { Combobox } from "@base-ui/react/combobox"
import { Popover } from "@base-ui/react/popover"
import { ChevronDown, EyeIcon, PencilIcon, Paperclip, MessageSquare, Tag, Trash2, ListChecks, X } from "lucide-react"
import { HostPopoverPositioner, useHostCollisionPadding } from "./host-layout"
import { RichText } from "./rich-text"
import { ActionButton } from "../components/ui/button"
import { Textarea } from "../components/ui/textarea"
import { Picker } from "./controls"
import type { IssueDraft } from "./drop"
import { draftFromDrop } from "./drop"
import { IssueType } from "../types"
import { PRIORITIES, priorityLabel, typeLabel } from "./presentation"
import { IssueTypeMarker, PriorityMarker } from "./issue-badges"
import { Modal } from "./modal"
import { labelSuggestions, labelToAdd } from "./issue-labels"
import "./issue-labels.css"
import "./composer-title.css"

export function IssueComposer(props: {
  draft: IssueDraft
  busy: boolean
  error: string
  canPlan: boolean
  project: string
  knownLabels?: string[]
  onChange: (draft: IssueDraft) => void
  onClose: () => void
  onDiscard: () => void
  onError: (message: string) => void
  onSave: (openChat?: boolean) => void
  onPlan: () => void
}) {
  const [more, setMore] = useState(false)
  const discarding = useRef(false)
  return (
    <Modal
      title={props.draft.issueID ? "Edit issue" : "New issue"}
      subtitle={`${props.draft.issueID ? "Project" : "Create in"}: ${props.project}`}
      busy={props.busy}
      onClose={props.onClose}
      error={props.error}
      className="composer-modal"
      footer={
        <>
          <ActionButton
            variant="ghost"
            size="lg"
            disabled={props.busy}
            title="Close and keep your draft"
            onClick={props.onClose}
          >
            Close
          </ActionButton>
          <div className="composer-submit-group">
            <ActionButton
              size="lg"
              type="submit"
              form="issue-editor"
              disabled={props.busy || !props.draft.title.trim()}
              aria-busy={props.busy}
            >
              {props.busy ? "Saving…" : props.draft.issueID ? "Save changes" : "Create issue"}
              <kbd className="composer-shortcut" aria-hidden="true">
                {navigator.platform.includes("Mac") ? "⌘" : "Ctrl"} ↵
              </kbd>
            </ActionButton>
            <Popover.Root open={more} onOpenChange={setMore}>
              <Popover.Trigger
                render={
                  <ActionButton
                    size="icon-lg"
                    disabled={
                      props.busy ||
                      (!props.canPlan &&
                        !props.draft.title.trim() &&
                        !props.draft.description.trim() &&
                        !props.draft.labels?.length &&
                        !props.draft.pendingLabel?.trim() &&
                        props.draft.priority === 2 &&
                        props.draft.type === "task")
                    }
                    aria-label="More creation options"
                  >
                    <ChevronDown />
                  </ActionButton>
                }
              />
              <Popover.Portal>
                <HostPopoverPositioner side="top" sideOffset={8} align="end" className="popover-positioner">
                  <Popover.Popup className="issue-actions-menu" finalFocus={() => !discarding.current}>
                    {!props.draft.issueID && props.canPlan && (
                      <>
                        <ActionButton
                          variant="ghost"
                          size="lg"
                          disabled={props.busy || !props.draft.title.trim()}
                          title="Create one issue, then start a new chat"
                          onClick={() => {
                            setMore(false)
                            props.onSave(true)
                          }}
                        >
                          <MessageSquare /> Create & chat
                        </ActionButton>
                        <ActionButton
                          variant="ghost"
                          size="lg"
                          disabled={props.busy}
                          title={
                            props.draft.title.trim() || props.draft.description.trim()
                              ? "Plan this draft in a new chat without creating an issue"
                              : "Ask ChatGPT to inspect this project and suggest useful work"
                          }
                          onClick={() => {
                            setMore(false)
                            props.onPlan()
                          }}
                        >
                          <ListChecks />
                          {props.draft.title.trim() || props.draft.description.trim() ? "Plan in chat" : "Suggest work"}
                        </ActionButton>
                      </>
                    )}
                    <ActionButton
                      variant="ghost"
                      size="lg"
                      disabled={props.busy}
                      onClick={() => {
                        discarding.current = true
                        props.onDiscard()
                      }}
                    >
                      <Trash2 /> Discard draft
                    </ActionButton>
                  </Popover.Popup>
                </HostPopoverPositioner>
              </Popover.Portal>
            </Popover.Root>
          </div>
        </>
      }
    >
      <IssueEditor
        draft={props.draft}
        busy={props.busy}
        knownLabels={props.knownLabels}
        onChange={props.onChange}
        onError={props.onError}
        onSave={() => props.onSave()}
      />
    </Modal>
  )
}

export function IssueEditor(props: {
  draft: IssueDraft
  busy: boolean
  knownLabels?: string[]
  onChange: (draft: IssueDraft) => void
  onError: (message: string) => void
  onSave: () => void
}) {
  const fileInput = useRef<HTMLInputElement>(null)
  const titleInput = useRef<HTMLTextAreaElement>(null)
  const label = props.draft.pendingLabel ?? ""
  const [labelOpen, setLabelOpen] = useState(false)
  const [tagging, setTagging] = useState(!!props.draft.labels?.length || !!label)
  const [preview, setPreview] = useState(false)
  const [dragging, setDragging] = useState(false)
  useLayoutEffect(() => {
    const input = titleInput.current
    if (!input) return
    const resize = () => {
      input.style.height = "auto"
      input.style.height = `${input.scrollHeight + input.offsetHeight - input.clientHeight}px`
    }
    resize()
    let width = input.clientWidth
    const observer = new ResizeObserver(() => {
      if (input.clientWidth === width) return
      width = input.clientWidth
      resize()
    })
    observer.observe(input)
    return () => observer.disconnect()
  }, [props.draft.title])
  const highlightedLabel = useRef<string | undefined>(undefined)
  const collisionPadding = useHostCollisionPadding()
  const suggestions = labelSuggestions(props.knownLabels ?? [], props.draft.labels ?? [], label)
  const addLabel = (input: string) => {
    try {
      const value = labelToAdd(input)
      if (!value) return
      props.onChange({ ...props.draft, labels: [...new Set([...(props.draft.labels ?? []), value])], pendingLabel: "" })
      setLabelOpen(false)
    } catch (cause) {
      props.onError(cause instanceof Error ? cause.message : String(cause))
    }
  }
  const editor = useRef<typeof props | null>(null)
  useLayoutEffect(() => {
    editor.current = props
    return () => {
      editor.current = null
    }
  })
  const importBrief = async (transfer: Parameters<typeof draftFromDrop>[0]) => {
    setPreview(false)
    await draftFromDrop(transfer)
      .then((incoming) => {
        const current = editor.current
        if (!current || current.busy) return
        const description =
          current.draft.title || current.draft.description
            ? [current.draft.description, incoming.title, incoming.description].filter(Boolean).join("\n\n")
            : incoming.description
        if (description.length > 50000) throw new Error("Keep the combined description under 50,000 characters.")
        current.onChange({ ...current.draft, title: current.draft.title || incoming.title, description })
      })
      .catch((cause: unknown) => editor.current?.onError(cause instanceof Error ? cause.message : String(cause)))
  }
  return (
    <form
      id="issue-editor"
      className={`editor-form ${dragging ? "editor-dragging" : ""}`}
      onSubmit={(event) => {
        event.preventDefault()
        if (!props.busy && props.draft.title.trim()) props.onSave()
      }}
      onDragOver={(event) => {
        if (props.busy || props.draft.issueID) return
        event.preventDefault()
        setDragging(true)
      }}
      onDragLeave={(event) => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget))
          setDragging(false)
      }}
      onDrop={(event) => {
        setDragging(false)
        if (props.busy || props.draft.issueID) return
        event.preventDefault()
        event.stopPropagation()
        void importBrief(event.dataTransfer)
      }}
      onKeyDown={(event) => {
        if (!event.nativeEvent.isComposing && (event.metaKey || event.ctrlKey) && event.key === "Enter") {
          event.preventDefault()
          if (!props.busy) event.currentTarget.requestSubmit()
        }
      }}
    >
      <div className="field">
        <label htmlFor="new-title" className="composer-field-label">
          Title
        </label>
        <Textarea
          id="new-title"
          ref={titleInput}
          rows={1}
          className="composer-title"
          value={props.draft.title}
          autoFocus
          autoComplete="off"
          onChange={(event) => props.onChange({ ...props.draft, title: event.target.value })}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.key !== "Enter" || event.shiftKey) return
            event.preventDefault()
            event.stopPropagation()
            if (!props.busy) event.currentTarget.form?.requestSubmit()
          }}
          placeholder="Give this issue a clear title"
          required
          maxLength={500}
          disabled={props.busy}
        />
      </div>
      <div className="field">
        <label htmlFor="new-description" className="composer-field-label">
          Description <span>Optional</span>
        </label>
        <div className="composer-description">
          {preview ? (
            <div className="draft-preview" role="region" aria-label="Description preview">
              <RichText>{props.draft.description}</RichText>
            </div>
          ) : (
            <Textarea
              id="new-description"
              rows={3}
              value={props.draft.description}
              maxLength={50000}
              disabled={props.busy}
              onChange={(event) => props.onChange({ ...props.draft, description: event.target.value })}
              placeholder="Context, constraints, and what done looks like…"
            />
          )}
          {dragging && (
            <p className="composer-drop-hint" role="status">
              Drop text to add it to this issue
            </p>
          )}
          <div className="composer-editor-tools">
            {!props.draft.issueID && (
              <>
                <ActionButton
                  variant="ghost"
                  size="sm"
                  disabled={props.busy}
                  title="Append a Markdown or text file to the description"
                  onClick={() => fileInput.current?.click()}
                >
                  <Paperclip /> Import text
                </ActionButton>
                <input
                  hidden
                  ref={fileInput}
                  type="file"
                  accept=".md,.markdown,.txt"
                  aria-label="Issue brief"
                  onChange={(event) => {
                    if (event.target.files?.length) void importBrief({ files: event.target.files, getData: () => "" })
                    event.target.value = ""
                  }}
                />
              </>
            )}
            <span className="composer-markdown-hint">Markdown</span>
            {!!props.draft.description.trim() && (
              <ActionButton
                variant="ghost"
                size="sm"
                disabled={props.busy}
                aria-label={preview ? "Write description" : "Preview description"}
                aria-pressed={preview}
                onClick={() => setPreview((value) => !value)}
              >
                {preview ? <PencilIcon /> : <EyeIcon />} {preview ? "Write" : "Preview"}
              </ActionButton>
            )}
          </div>
        </div>
      </div>
      <div className="composer-properties">
        <div className="composer-property">
          <label htmlFor="new-type">Type</label>
          <Picker
            compact
            id="new-type"
            value={props.draft.type}
            disabled={props.busy}
            options={Array.from(new Set([...IssueType.options, props.draft.type])).map((value) => ({
              value,
              label: typeLabel(value),
              icon: <IssueTypeMarker type={value} />,
            }))}
            onChange={(option) => props.onChange({ ...props.draft, type: option.value })}
          />
        </div>
        <div className="composer-property">
          <label htmlFor="new-priority">Priority</label>
          <Picker
            compact
            id="new-priority"
            value={String(props.draft.priority)}
            disabled={props.busy}
            options={PRIORITIES.map((_, index) => ({
              value: String(index),
              label: priorityLabel(index),
              icon: <PriorityMarker priority={index} />,
            }))}
            onChange={(option) => props.onChange({ ...props.draft, priority: Number(option.value) })}
          />
        </div>
        <div className="composer-labels">
          {!tagging && (
            <ActionButton variant="ghost" size="sm" disabled={props.busy} onClick={() => setTagging(true)}>
              <Tag /> Add labels
            </ActionButton>
          )}
          {tagging && (
            <>
              {(props.draft.labels ?? []).map((value) => (
                <span className="composer-label-chip" key={value}>
                  {value}
                  <button
                    type="button"
                    disabled={props.busy}
                    aria-label={`Remove label ${value}`}
                    onClick={() =>
                      props.onChange({ ...props.draft, labels: props.draft.labels?.filter((item) => item !== value) })
                    }
                  >
                    <X />
                  </button>
                </span>
              ))}
              <Combobox.Root
                multiple
                items={suggestions}
                filter={null}
                value={props.draft.labels ?? []}
                inputValue={label}
                open={labelOpen && suggestions.length > 0}
                onOpenChange={setLabelOpen}
                onInputValueChange={(value, details) => {
                  // The combobox clears its filter on blur. A typed label is part of the draft.
                  if (details.reason === "input-change") props.onChange({ ...props.draft, pendingLabel: value })
                }}
                onItemHighlighted={(value) => {
                  highlightedLabel.current = value
                }}
                onValueChange={(values) => {
                  props.onChange({ ...props.draft, labels: values, pendingLabel: "" })
                  setLabelOpen(false)
                }}
              >
                <Combobox.Input
                  data-slot="input"
                  className="composer-label-input"
                  autoFocus={!props.draft.labels?.length}
                  aria-label="Add label"
                  placeholder="Add label…"
                  disabled={props.busy}
                  maxLength={100}
                  onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing) return
                    // Escape outside the suggestion list must preserve the draft's selected labels.
                    if (event.key === "Escape" && !labelOpen) event.preventBaseUIHandler()
                    if (event.key === "Backspace" && !label && props.draft.labels?.length) {
                      event.preventBaseUIHandler()
                      event.preventDefault()
                      props.onChange({ ...props.draft, labels: props.draft.labels.slice(0, -1) })
                      return
                    }
                    if (!["Enter", "Tab", ","].includes(event.key) || !label.trim()) return
                    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                      event.preventBaseUIHandler()
                      return
                    }
                    if (event.key === "Enter" && labelOpen && suggestions.length && highlightedLabel.current) return
                    event.preventBaseUIHandler()
                    event.preventDefault()
                    event.stopPropagation()
                    addLabel(label)
                  }}
                />
                <Combobox.Portal>
                  <Combobox.Positioner
                    sideOffset={6}
                    align="start"
                    collisionPadding={collisionPadding}
                    className="label-suggestions-positioner"
                  >
                    <Combobox.Popup className="label-suggestions-popup">
                      <Combobox.List>
                        {(value: string) => (
                          <Combobox.Item key={value} value={value} className="label-suggestion">
                            <Tag aria-hidden="true" />
                            {value}
                          </Combobox.Item>
                        )}
                      </Combobox.List>
                    </Combobox.Popup>
                  </Combobox.Positioner>
                </Combobox.Portal>
              </Combobox.Root>
              <span className="hint">Enter or Tab to add</span>
            </>
          )}
        </div>
      </div>
    </form>
  )
}
