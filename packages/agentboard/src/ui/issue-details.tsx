import "./issue-details-polish.css"
import { Tabs } from "@base-ui/react/tabs"
import { PencilIcon, EllipsisIcon, ChevronLeftIcon, ChevronRightIcon, Trash2 } from "lucide-react"
import { Popover } from "@base-ui/react/popover"
import { HostPopoverPositioner } from "./host-layout"
import { useEffect, useRef, useState } from "react"
import { ActionButton } from "../components/ui/button"
import { TextInput } from "../components/ui/input"
import { Textarea } from "../components/ui/textarea"
import { Picker } from "./controls"
import { RichText } from "./rich-text"
import { Copy, X, MessageSquare, MessageSquarePlus, Search } from "lucide-react"
import { IssueType } from "../types"
import type { AgentBoardBoard, AgentBoardCard } from "../types"
import { Modal } from "./modal"
import { IssueEditor } from "./issue-composer"
import { IssueActivityPanel } from "./issue-activity"
import type { ActivityPage } from "../activity"
import { IssueTypeMarker, PriorityMarker } from "./issue-badges"
import type { IssueDraft } from "./drop"
import {
  formatDate,
  PRIORITIES,
  priorityLabel,
  prerequisites,
  statusLabel,
  typeLabel,
  statusOptions,
  isDeferred,
  extraStatus,
  descriptionPreview,
} from "./presentation"

export function IssueDetails(props: {
  sheet: { open: boolean; onClosed: () => void }
  board: AgentBoardBoard
  card: AgentBoardCard
  cards: AgentBoardCard[]
  knownLabels?: string[]
  busy: boolean
  ready: boolean
  canHandoff: boolean
  canAttach?: boolean
  error: string
  notice: string
  notes: string
  onNotes: (value: string) => void
  onClose: () => void
  onSelect: (id: string) => void
  onEdit: () => void
  editDraft?: IssueDraft
  onDraftChange: (draft: IssueDraft) => void
  onDraftSave: () => void
  onDraftClose: () => void
  onDraftError: (message: string) => void
  onStatus: (status: string) => void
  onProperty: (value: { type?: string; priority?: number }) => void
  onReveal?: () => void
  previous?: string
  next?: string
  onHandoff: () => void
  onAttach: () => void
  onCopy: () => void
  onDelete: () => void
  onCopyData?: (value: string) => void
  onReadData?: (issueID: string) => Promise<Record<string, unknown>>
  onReadActivity?: (issueID: string) => Promise<ActivityPage>
  onOpenActivityLink?: (url: string) => void
  onDependency: (id: string, action: "add" | "remove") => void
  onAddNote: () => void
}) {
  const editButton = useRef<HTMLButtonElement>(null)
  const moreButton = useRef<HTMLButtonElement>(null)
  const dependencyButton = useRef<HTMLButtonElement>(null)
  const wasEditing = useRef(!!props.editDraft)
  const [search, setSearch] = useState("")
  const [adding, setAdding] = useState(false)
  const [more, setMore] = useState(false)
  const [tab, setTab] = useState("details")
  const [dataAttempt, setDataAttempt] = useState(0)
  const [dataState, setDataState] = useState<{ key: string; value?: Record<string, unknown>; error?: string }>({
    key: "",
  })
  const dataReader = useRef(props.onReadData)
  dataReader.current = props.onReadData
  const dataKey = `${props.board.project.id}:${props.card.issue.id}:${String(props.card.issue.raw.updated_at ?? "")}`
  useEffect(() => {
    if (tab !== "data") return
    let active = true
    setDataState({ key: dataKey })
    const read = dataReader.current
    if (!read) {
      setDataState({ key: dataKey, error: "Complete issue data is unavailable. Reopen the board to try again." })
      return
    }
    void read(props.card.issue.id)
      .then((value) => {
        if (active) setDataState({ key: dataKey, value })
      })
      .catch((cause: unknown) => {
        if (active) setDataState({ key: dataKey, error: cause instanceof Error ? cause.message : String(cause) })
      })
    return () => {
      active = false
    }
  }, [tab, dataKey, dataAttempt])
  useEffect(() => {
    setSearch("")
    setAdding(false)
    setMore(false)
  }, [props.card.issue.id])
  useEffect(() => {
    if (wasEditing.current && !props.editDraft) editButton.current?.focus()
    wasEditing.current = !!props.editDraft
  }, [!!props.editDraft])
  const dependencies = prerequisites(props.board, props.card.issue.id)
  const dependents = props.board.graph.dependencies.filter(
    (edge) => edge.type === "blocks" && edge.toIssueID === props.card.issue.id,
  )
  const related = props.board.graph.dependencies.filter(
    (edge) => edge.fromIssueID === props.card.issue.id && edge.type !== "blocks",
  )
  const byID = new Map(props.cards.map((card) => [card.issue.id, card]))
  const waiting = dependencies.some((edge) => byID.get(edge.toIssueID)?.column !== "closed")
  const dependencyGroups = [
    { title: "Blocked by", edges: dependencies.filter((edge) => byID.get(edge.toIssueID)?.column !== "closed") },
    { title: "Depends on", edges: dependencies.filter((edge) => byID.get(edge.toIssueID)?.column === "closed") },
  ].filter((group) => group.edges.length)
  const discussion =
    props.card.issue.blocked ||
    isDeferred(props.card) ||
    extraStatus(props.card) ||
    ["needs_review", "closed"].includes(props.card.column)
  const candidates = props.cards.filter(
    (card) =>
      card.issue.id !== props.card.issue.id &&
      !dependencies.some((edge) => edge.toIssueID === card.issue.id) &&
      `${card.issue.title} ${card.issue.id}`.toLowerCase().includes(search.trim().toLowerCase()),
  )
  const data = dataState.key === dataKey && dataState.value ? JSON.stringify(dataState.value, null, 2) : undefined
  const dataError = dataState.key === dataKey ? dataState.error : undefined
  const created = ["created_at", "createdAt", "created", "opened_at", "openedAt"]
    .map((key) => formatDate(props.card.issue.raw[key]))
    .find((value) => value !== "Not available")
  const updated = ["updated_at", "updatedAt", "updated", "modified_at", "modifiedAt", "last_modified", "lastModified"]
    .map((key) => formatDate(props.card.issue.raw[key]))
    .find((value) => value !== "Not available")
  return (
    <Tabs.Root value={tab} onValueChange={setTab} className="contents">
      <Modal
        sheet={{ ...props.sheet, section: props.editDraft ? "edit" : tab }}
        title={props.editDraft ? "Edit issue" : props.card.issue.title}
        subtitle={props.card.issue.id}
        subtitleIcon={
          <span
            className={`status-dot ${isDeferred(props.card) ? "deferred" : props.card.issue.blocked && props.card.column !== "closed" ? "blocked" : props.card.column}`}
            aria-hidden="true"
          />
        }
        busy={props.busy}
        onClose={props.onClose}
        error={props.error}
        className={props.editDraft ? "details-modal editing-issue" : "details-modal"}
        bodyHeader={
          <Tabs.List className="sheet-tabs" aria-label="Issue information">
            <Tabs.Tab value="details">Details</Tabs.Tab>
            <Tabs.Tab value="notes" disabled={!!props.editDraft}>
              Notes
            </Tabs.Tab>
            {props.onReadActivity && (
              <Tabs.Tab value="activity" disabled={!!props.editDraft}>
                Activity
              </Tabs.Tab>
            )}
            <Tabs.Tab value="data" disabled={!!props.editDraft}>
              Issue data
            </Tabs.Tab>
          </Tabs.List>
        }
        headerActions={
          <div className="sheet-actions">
            <ActionButton
              ref={editButton}
              variant="ghost"
              size="lg"
              disabled={props.busy}
              onClick={() => {
                setTab("details")
                if (props.editDraft) {
                  document.getElementById("new-title")?.focus()
                  return
                }
                setAdding(false)
                props.onEdit()
              }}
              aria-label="Edit issue"
              aria-pressed={!!props.editDraft}
            >
              <PencilIcon /> {props.editDraft ? "Editing" : "Edit"}
            </ActionButton>
            <Popover.Root open={more} onOpenChange={setMore}>
              <Popover.Trigger
                render={
                  <ActionButton
                    variant="ghost"
                    size="icon-lg"
                    disabled={props.busy}
                    ref={moreButton}
                    aria-label="More issue actions"
                    title="More issue actions"
                  >
                    <EllipsisIcon />
                  </ActionButton>
                }
              />
              <Popover.Portal>
                <HostPopoverPositioner sideOffset={8} align="end" className="popover-positioner">
                  <Popover.Popup
                    className="issue-actions-menu"
                    finalFocus={() => (adding ? document.getElementById("prerequisite-search") : true)}
                  >
                    {!dependencies.length && (
                      <ActionButton
                        variant="ghost"
                        size="lg"
                        onClick={() => {
                          setMore(false)
                          setAdding(true)
                          setSearch("")
                          setTab("details")
                        }}
                      >
                        Add dependency
                      </ActionButton>
                    )}
                    <ActionButton
                      variant="ghost"
                      size="lg"
                      onClick={() => {
                        setMore(false)
                        props.onCopy()
                      }}
                    >
                      <Copy /> Copy issue ID
                    </ActionButton>
                    {props.canAttach && (
                      <ActionButton
                        variant="ghost"
                        size="lg"
                        disabled={props.busy || !props.ready}
                        title="Add this issue as context to the current chat without sending a message"
                        onClick={() => {
                          setMore(false)
                          props.onAttach()
                        }}
                      >
                        <MessageSquarePlus /> Add to current chat
                      </ActionButton>
                    )}
                    {(props.previous || props.next) && (
                      <div className="sheet-navigation-menu" role="group" aria-label="Browse issues">
                        <ActionButton
                          variant="ghost"
                          size="lg"
                          disabled={props.busy || !props.previous}
                          onClick={() => {
                            setMore(false)
                            if (props.previous) props.onSelect(props.previous)
                          }}
                        >
                          <ChevronLeftIcon /> Previous issue <kbd>K</kbd>
                        </ActionButton>
                        <ActionButton
                          variant="ghost"
                          size="lg"
                          disabled={props.busy || !props.next}
                          onClick={() => {
                            setMore(false)
                            if (props.next) props.onSelect(props.next)
                          }}
                        >
                          <ChevronRightIcon /> Next issue <kbd>J</kbd>
                        </ActionButton>
                      </div>
                    )}
                    <div className="sheet-navigation-menu">
                      <ActionButton
                        variant="ghost"
                        size="lg"
                        className="issue-delete-action"
                        disabled={props.busy || !!props.editDraft}
                        onClick={() => {
                          setMore(false)
                          props.onDelete()
                        }}
                      >
                        <Trash2 /> Delete issue…
                      </ActionButton>
                    </div>
                  </Popover.Popup>
                </HostPopoverPositioner>
              </Popover.Portal>
            </Popover.Root>
          </div>
        }
        footer={
          <div className="sheet-next-step">
            <div className="sheet-next-actions">
              {props.editDraft ? (
                <>
                  <ActionButton
                    variant="ghost"
                    size="lg"
                    disabled={props.busy}
                    title="Discard unsaved edits and return to issue details"
                    onClick={props.onDraftClose}
                  >
                    Cancel
                  </ActionButton>
                  <ActionButton
                    size="lg"
                    type="submit"
                    form="issue-editor"
                    disabled={props.busy || !props.editDraft.title.trim()}
                    aria-busy={props.busy}
                  >
                    {props.busy ? "Saving…" : "Save changes"}
                  </ActionButton>
                </>
              ) : tab === "notes" ? (
                <ActionButton
                  size="lg"
                  type="submit"
                  form="issue-note-form"
                  disabled={props.busy || !props.notes.trim()}
                >
                  Add note
                </ActionButton>
              ) : (
                <>
                  {(isDeferred(props.card) ||
                    extraStatus(props.card) ||
                    props.card.column === "closed" ||
                    props.card.column === "needs_review") && (
                    <ActionButton
                      size="lg"
                      disabled={props.busy}
                      onClick={() => props.onStatus(props.card.column === "needs_review" ? "closed" : "open")}
                    >
                      {props.card.column === "needs_review"
                        ? "Mark done"
                        : props.card.column === "closed"
                          ? "Reopen issue"
                          : "Resume issue"}
                    </ActionButton>
                  )}
                  <ActionButton
                    variant={
                      isDeferred(props.card) ||
                      extraStatus(props.card) ||
                      ["closed", "needs_review"].includes(props.card.column)
                        ? "outline"
                        : "default"
                    }
                    size="lg"
                    disabled={props.busy || !props.ready}
                    title={
                      props.canHandoff
                        ? `Send this issue to a new ChatGPT chat for ${discussion ? "discussion" : "work"}. Its status stays unchanged.`
                        : props.canAttach
                          ? "Attach this issue as context without sending a message"
                          : "Prepare a prompt to paste into chat"
                    }
                    onClick={props.canHandoff || !props.canAttach ? props.onHandoff : props.onAttach}
                  >
                    <MessageSquare />
                    {!props.canHandoff
                      ? props.canAttach
                        ? "Add to current chat"
                        : "Prepare chat draft"
                      : props.card.issue.blocked
                        ? "Discuss blockers"
                        : discussion
                          ? "Discuss issue"
                          : "Work on issue"}
                  </ActionButton>
                </>
              )}
            </div>
            {props.notice && <p role="status">{props.notice}</p>}
          </div>
        }
      >
        <Tabs.Panel value="details">
          {!props.editDraft && (
            <div className="sheet-summary">
              {props.onReveal && (
                <div className="selection-scope">
                  <span>Outside current filters</span>
                  <ActionButton variant="ghost" size="lg" onClick={props.onReveal}>
                    Show on board
                  </ActionButton>
                </div>
              )}
              <div className="sheet-status">
                <label htmlFor="issue-status">Status</label>
                <Picker
                  id="issue-status"
                  value={isDeferred(props.card) || extraStatus(props.card) ? "current" : props.card.column}
                  disabled={props.busy}
                  options={statusOptions(props.card)}
                  onChange={(option) => props.onStatus(option.value)}
                />
              </div>
              <div className="sheet-status">
                <label htmlFor="issue-type">Type</label>
                <Picker
                  id="issue-type"
                  value={String(props.card.issue.raw.issue_type ?? "unspecified")}
                  disabled={props.busy}
                  options={Array.from(
                    new Set([String(props.card.issue.raw.issue_type ?? "unspecified"), ...IssueType.options]),
                  ).map((value) => ({
                    value,
                    label: value === "unspecified" ? "No type" : typeLabel(value),
                    icon: <IssueTypeMarker type={value} />,
                    disabled: !IssueType.safeParse(value).success,
                  }))}
                  onChange={(option) => props.onProperty({ type: option.value })}
                />
              </div>
              <div className="sheet-status">
                <label htmlFor="issue-priority">Priority</label>
                <Picker
                  id="issue-priority"
                  value={props.card.issue.priority === undefined ? "unspecified" : String(props.card.issue.priority)}
                  disabled={props.busy}
                  options={[
                    ...(!PRIORITIES[Number(props.card.issue.priority)] || props.card.issue.priority === undefined
                      ? [
                          {
                            value:
                              props.card.issue.priority === undefined
                                ? "unspecified"
                                : String(props.card.issue.priority),
                            label: "No priority",
                            disabled: true,
                          },
                        ]
                      : []),
                    ...PRIORITIES.map((_, value) => ({
                      value: String(value),
                      label: priorityLabel(value),
                      icon: <PriorityMarker priority={value} />,
                    })),
                  ]}
                  onChange={(option) => props.onProperty({ priority: Number(option.value) })}
                />
              </div>
            </div>
          )}
          {!props.editDraft && isDeferred(props.card) && (
            <p className="explanation">
              {props.card.issue.raw.defer_until
                ? `Deferred until ${formatDate(props.card.issue.raw.defer_until)}.`
                : "Deferred in Beads."}{" "}
              Choose To do to resume it.
            </p>
          )}
          {!props.editDraft && props.card.issue.blocked && (
            <p className="explanation warning">
              {waiting
                ? "Resolve the blockers below to start this issue."
                : "Marked as blocked. Return it to To do when it is ready."}
              {!waiting && (
                <ActionButton variant="ghost" size="lg" disabled={props.busy} onClick={() => props.onStatus("open")}>
                  Mark ready
                </ActionButton>
              )}
            </p>
          )}
          {props.editDraft ? (
            <div className="sheet-inline-editor">
              <IssueEditor
                key={props.editDraft.issueID}
                draft={props.editDraft}
                busy={props.busy}
                knownLabels={props.knownLabels}
                onChange={props.onDraftChange}
                onSave={props.onDraftSave}
                onError={props.onDraftError}
              />
            </div>
          ) : (
            <>
              {!!props.card.issue.labels?.filter((label) => label !== "agentboard:review").length && (
                <div className="tags">
                  {props.card.issue.labels
                    .filter((label) => label !== "agentboard:review")
                    .map((label) => (
                      <span key={label}>{label}</span>
                    ))}
                </div>
              )}
              <section className="detail-section issue-description" aria-label="Description">
                <h3>Description</h3>
                {props.card.issue.description ? (
                  <RichText>{props.card.issue.description}</RichText>
                ) : (
                  <p className="hint">No description yet. Add context with Edit issue.</p>
                )}
                {(created || updated) && (
                  <div className="issue-dates">
                    {created && <span>Created {created}</span>}
                    {updated && <span>Updated {updated}</span>}
                  </div>
                )}
              </section>
            </>
          )}
          {!props.editDraft && (dependencies.length > 0 || adding) && (
            <section className={`detail-section ${dependencies.length ? "" : "empty-dependencies"}`}>
              <div className="section-heading">
                {!!dependencies.length && (
                  <h3>
                    {dependencyGroups[0]?.title}{" "}
                    <span className="section-count">{dependencyGroups[0]?.edges.length}</span>
                  </h3>
                )}
                <ActionButton
                  variant="ghost"
                  size="lg"
                  disabled={props.busy}
                  ref={dependencyButton}
                  onClick={() => {
                    setAdding((value) => !value)
                    setSearch("")
                  }}
                >
                  {adding ? "Cancel" : "Add dependency"}
                </ActionButton>
              </div>
              {adding && <p className="hint">Choose work that must finish before this issue can start.</p>}

              {dependencyGroups.map((group, index) => (
                <div className="dependency-group" key={group.title}>
                  {index > 0 && (
                    <h3>
                      {group.title} <span className="section-count">{group.edges.length}</span>
                    </h3>
                  )}
                  <ul className="dependency-list">
                    {group.edges.map((edge) => (
                      <li key={edge.toIssueID}>
                        <button
                          className="dependency-open"
                          disabled={props.busy || !byID.has(edge.toIssueID)}
                          onClick={() => props.onSelect(edge.toIssueID)}
                        >
                          <DependencyContent id={edge.toIssueID} card={byID.get(edge.toIssueID)} />
                        </button>
                        <ActionButton
                          variant="ghost"
                          size="icon-lg"
                          disabled={props.busy}
                          aria-label={`Remove prerequisite ${byID.get(edge.toIssueID)?.issue.title ?? edge.toIssueID}`}
                          onClick={() => props.onDependency(edge.toIssueID, "remove")}
                        >
                          <X />
                        </ActionButton>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              {adding && (
                <div className="dependency-search">
                  <label htmlFor="prerequisite-search">Find an issue</label>
                  <div className="input-group">
                    <span className="input-leading" aria-hidden="true">
                      {<Search />}
                    </span>
                    <TextInput
                      id="prerequisite-search"
                      autoFocus
                      value={search}
                      placeholder="Search title or issue ID"
                      onKeyDown={(event) => {
                        if (event.key !== "Escape" || event.nativeEvent.isComposing) return
                        event.preventDefault()
                        event.stopPropagation()
                        if (search) return setSearch("")
                        setAdding(false)
                        const trigger = dependencies.length ? dependencyButton : moreButton
                        trigger.current?.focus()
                      }}
                      onChange={(event) => setSearch(event.target.value)}
                      disabled={props.busy}
                    />
                  </div>
                  <ul className="candidate-list">
                    {candidates.slice(0, 8).map((card) => (
                      <li key={card.issue.id}>
                        <div>
                          <strong>{card.issue.title}</strong>
                          <small>
                            {card.issue.id} · {statusLabel(card)}
                          </small>
                        </div>
                        <ActionButton
                          variant="outline"
                          size="lg"
                          disabled={props.busy}
                          aria-label={`Add prerequisite ${card.issue.title}`}
                          onClick={() => props.onDependency(card.issue.id, "add")}
                        >
                          Add
                        </ActionButton>
                      </li>
                    ))}
                  </ul>
                  <p className="hint">
                    {!candidates.length
                      ? "No other issues match your search."
                      : candidates.length > 8
                        ? `Showing 8 of ${candidates.length}. Search to narrow the list.`
                        : `${candidates.length} ${candidates.length === 1 ? "issue" : "issues"} available.`}
                  </p>
                </div>
              )}
            </section>
          )}
          {!props.editDraft && !!dependents.length && (
            <section className="detail-section">
              <h3>
                {props.card.column === "closed" ? "Required by" : "Blocks"}{" "}
                <span className="section-count">{dependents.length}</span>
              </h3>
              <ul className="dependency-list">
                {dependents.map((edge) => (
                  <li key={edge.fromIssueID}>
                    <button
                      className="dependency-open"
                      disabled={props.busy || !byID.has(edge.fromIssueID)}
                      onClick={() => props.onSelect(edge.fromIssueID)}
                    >
                      <DependencyContent id={edge.fromIssueID} card={byID.get(edge.fromIssueID)} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {!props.editDraft && !!related.length && (
            <section className="detail-section">
              <h3>Related work</h3>
              <ul className="dependency-list">
                {related.map((edge) => (
                  <li key={`${edge.type}:${edge.toIssueID}`}>
                    <button
                      className="dependency-open"
                      disabled={props.busy || !byID.has(edge.toIssueID)}
                      onClick={() => props.onSelect(edge.toIssueID)}
                    >
                      <DependencyContent
                        id={edge.toIssueID}
                        card={byID.get(edge.toIssueID)}
                        relation={edge.type === "parent-child" ? "Parent issue" : typeLabel(edge.type)}
                      />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {!props.editDraft && !!props.card.issue.raw.acceptance_criteria && (
            <section className="detail-section">
              <h3>Acceptance criteria</h3>
              <RichText>{String(props.card.issue.raw.acceptance_criteria)}</RichText>
            </section>
          )}
          {!props.editDraft && !!props.card.issue.raw.design && (
            <section className="detail-section">
              <h3>Design</h3>
              <RichText>{String(props.card.issue.raw.design)}</RichText>
            </section>
          )}
          {!props.editDraft && !!props.card.issue.raw.close_reason && (
            <section className="detail-section">
              <h3>Close reason</h3>
              <RichText>{String(props.card.issue.raw.close_reason)}</RichText>
            </section>
          )}
        </Tabs.Panel>
        <Tabs.Panel value="notes">
          <section className="detail-section">
            {!!props.card.issue.raw.notes && <RichText>{String(props.card.issue.raw.notes)}</RichText>}
            <form
              id="issue-note-form"
              className="note-form"
              onSubmit={(event) => {
                event.preventDefault()
                if (props.busy || !props.notes.trim()) return
                props.onAddNote()
              }}
              onKeyDown={(event) => {
                if (!event.nativeEvent.isComposing && (event.metaKey || event.ctrlKey) && event.key === "Enter") {
                  event.preventDefault()
                  event.currentTarget.requestSubmit()
                }
              }}
            >
              <label htmlFor="note">Add a note</label>
              <Textarea
                id="note"
                rows={3}
                disabled={props.busy}
                maxLength={50000}
                placeholder="Progress, a decision, or review feedback"
                value={props.notes}
                onChange={(event) => props.onNotes(event.target.value)}
              />
            </form>
          </section>
        </Tabs.Panel>
        {props.onReadActivity && (
          <Tabs.Panel value="activity">
            {tab === "activity" && (
              <IssueActivityPanel
                key={`${props.board.project.id}:${props.card.issue.id}`}
                issueID={props.card.issue.id}
                onRead={props.onReadActivity}
                onOpenLink={props.onOpenActivityLink}
              />
            )}
          </Tabs.Panel>
        )}
        <Tabs.Panel value="data" className="sheet-data-panel">
          <div className="sheet-data-heading">
            <span>Read-only Beads data</span>
            {props.onCopyData && (
              <ActionButton
                variant="ghost"
                size="lg"
                disabled={props.busy || !data}
                onClick={() => {
                  if (data) props.onCopyData?.(data)
                }}
              >
                <Copy /> Copy JSON
              </ActionButton>
            )}
          </div>
          {data && (
            <pre className="issue-data" tabIndex={0} aria-label="Beads issue JSON">
              {data}
            </pre>
          )}
          {!data && !dataError && (
            <p className="hint" role="status">
              Loading complete issue data…
            </p>
          )}
          {dataError && (
            <div className="issue-data-error">
              <p role="alert">{dataError}</p>
              <ActionButton variant="outline" size="lg" onClick={() => setDataAttempt((value) => value + 1)}>
                Retry
              </ActionButton>
            </div>
          )}
        </Tabs.Panel>
      </Modal>
    </Tabs.Root>
  )
}

function DependencyContent(props: { id: string; card?: AgentBoardCard; relation?: string }) {
  const summary = descriptionPreview(props.card?.issue.description)
  return (
    <>
      <span className="dependency-meta">
        <code>{props.id}</code>
        {props.card?.issue.priority !== undefined && priorityLabel(props.card.issue.priority) !== "Unspecified" && (
          <PriorityMarker priority={Number(props.card.issue.priority)} />
        )}
        <span className="hint">{props.card ? statusLabel(props.card) : "Outside this board"}</span>
      </span>
      <strong>{props.card?.issue.title ?? "Issue not loaded in this board"}</strong>
      {props.relation && <span className="hint">{props.relation}</span>}
      {summary && <span className="dependency-preview hint">{summary}</span>}
    </>
  )
}
