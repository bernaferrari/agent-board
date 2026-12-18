import { ActionButton } from "../components/ui/button"
import { Fragment, memo, useEffect, useMemo, useRef } from "react"
import { createPortal } from "react-dom"
import { usePointerBoardDrag } from "./board-pointer-drag"
import "./board-dnd.css"
import "./board-spacing.css"
import "./list-parity.css"
import { REVIEW_LABEL } from "../types"
import type { CSSProperties, KeyboardEvent, RefObject } from "react"
import {
  CircleCheck,
  CircleDashed,
  CircleDot,
  Clock,
  Eye,
  GripVertical,
  LockKeyholeIcon,
  MessageSquare,
} from "lucide-react"
import { moveBefore } from "./board-order"
import { Picker } from "./controls"
import { IssueBadges } from "./issue-badges"
import type { AgentBoardCard, AgentBoardColumnID, AgentBoardDependency, BoardLayout } from "../types"
import {
  orderedBoardGroups,
  selectedCardLimit,
  activeBlockerCounts,
  descriptionPreview,
  statusLabel,
  statusOptions,
  isDeferred,
  extraStatus,
} from "./presentation"

type GroupID = AgentBoardColumnID | "blocked" | "deferred" | "other"

export function Kanban(props: {
  viewport: RefObject<HTMLElement | null>
  cards: AgentBoardCard[]
  allCards: AgentBoardCard[]
  dependencies: AgentBoardDependency[]
  layout?: BoardLayout
  busy: boolean
  filtered: boolean
  previews: boolean
  selectedID?: string
  dragID?: string
  onDrag: (id?: string) => void
  onSelect: (id: string) => void
  onChat?: (id: string) => void
  onMove: (id: string, status: string, before?: string) => void
  onColumns: (columns: BoardLayout["columns"]) => void
  limits: Record<GroupID, number>
  onMore: (status: GroupID, limit: number) => void
  dropColumn?: string
  onDropColumn: (value?: string) => void
}) {
  const groups = useMemo(
    () =>
      orderedBoardGroups(props.allCards, props.layout?.columns).map((group) => {
        const ids = new Set(group.cards.map((card) => card.issue.id))
        return { ...group, cards: props.cards.filter((card) => ids.has(card.issue.id)) }
      }),
    [props.allCards, props.cards, props.layout?.columns],
  )
  const visibleLimits = new Map(
    groups.map((group) => [group.id, selectedCardLimit(group.cards, props.limits[group.id], props.selectedID)]),
  )
  const selectedGroup = groups.find((group) => group.cards.some((card) => card.issue.id === props.selectedID))?.id
  const revealID = selectedGroup
    ? props.selectedID
    : props.filtered
      ? groups.find((group) => group.cards.length)?.cards[0].issue.id
      : undefined
  const blockers = useMemo(
    () => activeBlockerCounts(props.allCards, props.dependencies),
    [props.allCards, props.dependencies],
  )
  const drag = usePointerBoardDrag({ ...props, groups })
  const dragging = useRef(false)
  dragging.current = !!drag.preview
  useEffect(() => {
    const element = props.viewport.current
    if (!element || !revealID) return
    const reveal = () => {
      if (dragging.current) return
      const row = element.querySelector<HTMLElement>(`[data-issue-id="${CSS.escape(revealID)}"]`)
      const lane = row?.closest<HTMLElement>(".column-cards")
      if (row && lane) revealIssue(row, lane, "instant", element)
    }
    const observer = new ResizeObserver(reveal)
    observer.observe(element)
    // A touch fling can outlast a search update. Let the next deliberate gesture win.
    const pending = new AbortController()
    if (props.filtered && !selectedGroup && document.activeElement?.id === "issue-search") {
      const options = { once: true, signal: pending.signal }
      element.addEventListener("scrollend", reveal, options)
      element.addEventListener("pointerdown", () => pending.abort(), options)
      element.addEventListener("wheel", () => pending.abort(), { ...options, passive: true })
      element.addEventListener("keydown", () => pending.abort(), options)
    }
    reveal()
    return () => {
      pending.abort()
      observer.disconnect()
    }
  }, [revealID, selectedGroup, props.viewport, props.filtered])
  const cardPlaceholder =
    drag.preview?.kind === "card" && drag.preview.card ? (
      <div className="board-drop-placeholder" style={{ height: drag.preview.rect.height }} aria-hidden="true">
        <div className="card-open" style={{ opacity: 0.3 }}>
          <CardContent card={drag.preview.card} previews={props.previews} />
        </div>
      </div>
    ) : null
  const lanePlaceholder =
    drag.preview?.kind === "lane" ? (
      <div
        className="board-lane-placeholder"
        style={{ width: drag.preview.rect.width, height: drag.preview.rect.height }}
        aria-hidden="true"
      />
    ) : null
  return (
    <>
      <section
        ref={props.viewport}
        style={{ "--board-columns": groups.length } as CSSProperties}
        className={`kanban ${drag.preview ? "pointer-dragging" : ""}`}
        aria-label="Issue board"
        onKeyDown={navigateIssues}
        tabIndex={0}
        onDragStartCapture={(event) => event.preventDefault()}
        onClickCapture={drag.suppressClick}
        onPointerDownCapture={drag.preparePointer}
      >
        {groups.map((group, index) => (
          <Fragment key={group.id}>
            {drag.preview?.kind === "lane" && drag.columnBefore === group.id && lanePlaceholder}
            <section
              data-lane-id={group.id}
              className={`column ${drag.placement?.column === group.id ? "drop-target" : ""} ${drag.preview?.kind === "lane" && drag.preview.id === group.id ? "is-pointer-drag-source" : ""}`}
              aria-label={group.title}
            >
              <h2>
                <button
                  className="lane-title"
                  disabled={props.busy}
                  title="Drag to reorder lane. Alt + left or right arrow also moves it."
                  aria-label={`Reorder ${group.title} lane`}
                  onPointerDown={(event) => drag.begin(event, "lane", group.id)}
                  onClick={drag.suppressClick}
                  onKeyDown={(event) => {
                    if (!event.altKey || !["ArrowLeft", "ArrowRight"].includes(event.key)) return
                    event.preventDefault()
                    const target = groups[index + (event.key === "ArrowLeft" ? -1 : 1)]
                    if (target)
                      props.onColumns(
                        moveBefore(
                          groups.map((group) => group.id),
                          group.id,
                          event.key === "ArrowLeft" ? target.id : groups[index + 2]?.id,
                        ) as BoardLayout["columns"],
                      )
                  }}
                >
                  <LaneHeading id={group.id} title={group.title} count={group.cards.length} />
                  <span className="drag-grip" aria-hidden="true">
                    <GripVertical />
                  </span>
                </button>
              </h2>
              <div className="column-cards">
                {group.cards.slice(0, visibleLimits.get(group.id)).map((card, index) => (
                  <Fragment key={card.issue.id}>
                    {drag.placement?.column === group.id && drag.placement.before === card.issue.id && cardPlaceholder}
                    <article
                      data-issue-id={card.issue.id}
                      className={`issue-card ${drag.preview?.kind === "card" && drag.preview.id === card.issue.id ? "is-pointer-drag-source" : ""} ${props.selectedID === card.issue.id ? "is-selected" : ""}`}
                    >
                      <button
                        className="card-open"
                        disabled={props.busy}
                        aria-label={`Open issue: ${card.issue.title}, ${card.issue.id}${blockers.get(card.issue.id) ? ", blocked by " + blockers.get(card.issue.id) : ""}`}
                        title={card.issue.title}
                        onPointerDown={(event) => drag.begin(event, "card", card.issue.id)}
                        onClick={(event) => {
                          if (!drag.suppressClick(event)) props.onSelect(card.issue.id)
                        }}
                        onKeyDown={(event) => {
                          if (!event.altKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return
                          event.preventDefault()
                          event.stopPropagation()
                          if (event.key === "ArrowUp" && index > 0)
                            props.onMove(card.issue.id, group.id, group.cards[index - 1].issue.id)
                          if (event.key === "ArrowDown" && index < group.cards.length - 1)
                            props.onMove(card.issue.id, group.id, group.cards[index + 2]?.issue.id)
                        }}
                      >
                        <span className="drag-grip" aria-hidden="true">
                          <GripVertical />
                        </span>
                        <CardContent
                          card={card}
                          previews={props.previews}
                          hasChat={!!props.onChat}
                          blockerCount={blockers.get(card.issue.id) ?? 0}
                        />
                      </button>
                      {props.onChat && card.column !== "closed" && (
                        <ActionButton
                          className="card-chat"
                          variant="ghost"
                          size="sm"
                          disabled={props.busy}
                          aria-label={`Discuss ${card.issue.title} in a new chat`}
                          title="Discuss this issue in a new ChatGPT chat. Status stays unchanged."
                          onPointerDown={(event) => event.stopPropagation()}
                          onClick={(event) => {
                            if (!drag.suppressClick(event)) props.onChat?.(card.issue.id)
                          }}
                        >
                          <MessageSquare /> Chat
                        </ActionButton>
                      )}
                    </article>
                  </Fragment>
                ))}
                {drag.placement?.column === group.id && !drag.placement.before && cardPlaceholder}
                {group.cards.length > visibleLimits.get(group.id)! && (
                  <ActionButton
                    className="show-more"
                    variant="ghost"
                    size="lg"
                    onClick={() => props.onMore(group.id, visibleLimits.get(group.id)!)}
                  >
                    Show {Math.min(50, group.cards.length - visibleLimits.get(group.id)!)} more
                    {group.cards.length - visibleLimits.get(group.id)! > 50 &&
                      ` · ${group.cards.length - visibleLimits.get(group.id)!} remaining`}
                  </ActionButton>
                )}
                {!group.cards.length && drag.placement?.column !== group.id && (
                  <p className="column-empty">
                    {props.filtered
                      ? ["blocked", "deferred", "other"].includes(group.id)
                        ? "No matches"
                        : "No matches · drop here to move"
                      : group.id === "blocked"
                        ? "Nothing blocked"
                        : group.id === "needs_review"
                          ? "Nothing to review"
                          : "No issues"}
                  </p>
                )}
              </div>
            </section>
          </Fragment>
        ))}
        {drag.preview?.kind === "lane" && !drag.columnBefore && lanePlaceholder}
      </section>
      {drag.preview &&
        createPortal(
          <div
            ref={drag.previewRef}
            className="board-drag-preview"
            aria-hidden="true"
            style={{
              width: drag.preview.rect.width,
              height: drag.preview.rect.height,
              transform: `translate3d(${drag.preview.rect.left}px,${drag.preview.rect.top}px,0)`,
            }}
          >
            {drag.preview.kind === "card" && drag.preview.card ? (
              <article className="issue-card">
                <div className="card-open">
                  <CardContent
                    card={drag.preview.card}
                    previews={props.previews}
                    hasChat={!!props.onChat}
                    blockerCount={blockers.get(drag.preview.card.issue.id)}
                  />
                </div>
              </article>
            ) : (
              <section className="column">
                <h2>
                  <div className="lane-title">
                    <LaneHeading
                      id={drag.preview.group.id}
                      title={drag.preview.group.title}
                      count={drag.preview.group.cards.length}
                    />
                  </div>
                </h2>
                <div className="column-cards">
                  {drag.preview.group.cards
                    .slice(0, visibleLimits.get(drag.preview.group.id as GroupID))
                    .map((card) => (
                      <article className="issue-card" key={card.issue.id}>
                        <div className="card-open">
                          <CardContent
                            card={card}
                            previews={props.previews}
                            hasChat={!!props.onChat}
                            blockerCount={blockers.get(card.issue.id)}
                          />
                        </div>
                      </article>
                    ))}
                </div>
              </section>
            )}
          </div>,
          document.body,
        )}
    </>
  )
}

function LaneHeading(props: { id: string; title: string; count: number }) {
  const Icon = laneIcons.get(props.id) ?? CircleDashed
  return (
    <span className={`lane-label ${props.id}`}>
      <Icon aria-hidden="true" />
      {props.title}
      <span className="column-count">{props.count}</span>
    </span>
  )
}

const laneIcons = new Map([
  ["blocked", LockKeyholeIcon],
  ["in_progress", CircleDot],
  ["needs_review", Eye],
  ["closed", CircleCheck],
  ["deferred", Clock],
])

const CardContent = memo(function CardContent(props: {
  card: AgentBoardCard
  previews: boolean
  hasChat?: boolean
  blockerCount?: number
}) {
  const preview = props.previews && descriptionPreview(props.card.issue.description)
  return (
    <>
      <IssueBadges issue={props.card.issue} density="compact" />
      <strong data-status={props.card.column}>{props.card.issue.title}</strong>
      {preview && <span className="card-description">{preview}</span>}
      <span className={`card-footer ${props.hasChat && props.card.column !== "closed" ? "has-chat" : ""}`}>
        <span className="issue-id">{props.card.issue.id}</span>
        {extraStatus(props.card) && !isDeferred(props.card) && <span className="hint">{statusLabel(props.card)}</span>}
        {!!props.blockerCount && (
          <span
            className="card-blocker"
            title={`Blocked by ${props.blockerCount} unfinished ${props.blockerCount === 1 ? "issue" : "issues"}`}
            aria-label={`Blocked by ${props.blockerCount} unfinished ${props.blockerCount === 1 ? "issue" : "issues"}`}
          >
            <LockKeyholeIcon aria-hidden="true" />
            {props.blockerCount}
          </span>
        )}
        {!props.blockerCount &&
          props.card.issue.blocked &&
          props.card.column !== "closed" &&
          (props.card.column !== "open" || isDeferred(props.card) || !!extraStatus(props.card)) && (
            <span className="card-waiting">Blocked</span>
          )}
      </span>
    </>
  )
})

const ListPreview = memo(function ListPreview(props: { description: string }) {
  const preview = descriptionPreview(props.description)
  return preview ? <small>{preview}</small> : null
})

export function IssueList(props: {
  cards: AgentBoardCard[]
  allCards: AgentBoardCard[]
  dependencies: AgentBoardDependency[]
  layout?: BoardLayout
  onChat?: (id: string) => void
  busy: boolean
  selectedID?: string
  limit: number
  onMore: (limit: number) => void
  onSelect: (id: string) => void
  onStatus: (id: string, status: string) => void
}) {
  const viewport = useRef<HTMLDivElement>(null)
  const selectedRow = useRef<HTMLLIElement>(null)
  const keyboard = useRef(false)
  const limit = selectedCardLimit(props.cards, props.limit, props.selectedID)
  const selectedGroup = orderedBoardGroups(props.cards, props.layout?.columns).find((group) =>
    group.cards.some((card) => card.issue.id === props.selectedID),
  )?.id
  useEffect(() => {
    const keyed = () => {
      keyboard.current = true
    }
    const pointed = () => {
      keyboard.current = false
    }
    window.addEventListener("keydown", keyed, true)
    window.addEventListener("pointerdown", pointed, true)
    return () => {
      window.removeEventListener("keydown", keyed, true)
      window.removeEventListener("pointerdown", pointed, true)
    }
  }, [])
  useEffect(() => {
    const element = viewport.current
    const row = selectedRow.current
    if (!element || !row) return
    const reveal = () =>
      revealIssue(
        row,
        element,
        keyboard.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      )
    const frame = requestAnimationFrame(reveal)
    const observer = new ResizeObserver(reveal)
    observer.observe(element)
    observer.observe(row)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [props.selectedID, selectedGroup, limit])
  const blockers = useMemo(
    () => activeBlockerCounts(props.allCards, props.dependencies),
    [props.allCards, props.dependencies],
  )
  const visible = new Set(props.cards.slice(0, limit).map((card) => card.issue.id))
  return (
    <div ref={viewport} className="issue-list" aria-label="Issues grouped by status" onKeyDown={navigateIssues}>
      {orderedBoardGroups(props.cards, props.layout?.columns)
        .filter((group) => group.cards.some((card) => visible.has(card.issue.id)))
        .map((group) => (
          <section className="list-group" key={group.id} aria-label={group.title}>
            <h2>
              <LaneHeading id={group.id} title={group.title} count={group.cards.length} />
            </h2>
            <ul>
              {group.cards
                .filter((card) => visible.has(card.issue.id))
                .map((card) => {
                  const labels = (card.issue.labels ?? []).filter((label) => label !== REVIEW_LABEL)
                  const blockerCount = blockers.get(card.issue.id) ?? 0
                  return (
                    <li
                      ref={props.selectedID === card.issue.id ? selectedRow : undefined}
                      key={card.issue.id}
                      className={props.selectedID === card.issue.id ? "is-selected" : ""}
                    >
                      <button
                        className="list-title"
                        disabled={props.busy}
                        aria-label={`Open issue ${card.issue.id}: ${card.issue.title}${blockerCount ? ` · Blocked by ${blockerCount} unfinished ${blockerCount === 1 ? "issue" : "issues"}` : ""}`}
                        title={card.issue.title}
                        onClick={() => props.onSelect(card.issue.id)}
                      >
                        <span className="list-content">
                          <span className="issue-id" title={card.issue.id}>
                            {card.issue.id}
                          </span>
                          <span className="list-summary">
                            <span className="list-heading">
                              <strong>{card.issue.title}</strong>
                              {labels.length > 0 && (
                                <span className="list-labels" title={labels.join(" · ")}>
                                  {labels.slice(0, 2).map((label) => (
                                    <span key={label}>{label}</span>
                                  ))}
                                  {labels.length > 2 && <span className="list-label-more">+{labels.length - 2}</span>}
                                </span>
                              )}
                            </span>
                            {card.issue.description && <ListPreview description={card.issue.description} />}
                          </span>
                        </span>
                        <IssueBadges issue={card.issue} density="compact" />
                        {blockerCount > 0 && (
                          <span
                            className="list-blocker"
                            title={`Blocked by ${blockerCount} unfinished ${blockerCount === 1 ? "issue" : "issues"}`}
                            aria-label={`Blocked by ${blockerCount} unfinished ${blockerCount === 1 ? "issue" : "issues"}`}
                          >
                            <LockKeyholeIcon aria-hidden="true" />
                            {blockerCount}
                          </span>
                        )}
                      </button>
                      {props.onChat && (
                        <ActionButton
                          className="list-chat"
                          variant="ghost"
                          size="icon-lg"
                          disabled={props.busy}
                          aria-label={`Discuss ${card.issue.title} in a new chat`}
                          title="Discuss this issue in a new ChatGPT chat. Status stays unchanged."
                          onClick={() => props.onChat?.(card.issue.id)}
                        >
                          <MessageSquare />
                        </ActionButton>
                      )}
                      <Picker
                        compact
                        id={`status-${card.issue.id}`}
                        aria-label={`Status for ${card.issue.title}`}
                        value={isDeferred(card) || extraStatus(card) ? "current" : card.column}
                        disabled={props.busy}
                        options={statusOptions(card)}
                        onChange={(option) => props.onStatus(card.issue.id, option.value)}
                      />
                    </li>
                  )
                })}
            </ul>
          </section>
        ))}
      {props.cards.length > limit && (
        <ActionButton className="show-more" variant="ghost" size="lg" onClick={() => props.onMore(limit)}>
          Show {Math.min(100, props.cards.length - limit)} more
          {props.cards.length - limit > 100 && ` · ${props.cards.length - limit} remaining`}
        </ActionButton>
      )}
    </div>
  )
}

function navigateIssues(event: KeyboardEvent<HTMLElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return
  if (!(event.target instanceof HTMLButtonElement) || !event.target.matches(".card-open, .list-title")) return
  const board = event.currentTarget.classList.contains("kanban")
  const sideways = event.key === "ArrowLeft" || event.key === "ArrowRight"
  if (sideways ? !board : !["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return
  const lane = event.target.closest<HTMLElement>(".column-cards")
  const items = Array.from((lane ?? event.currentTarget).querySelectorAll<HTMLButtonElement>(".card-open, .list-title"))
  const index = items.indexOf(event.target)
  const direction = event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 1
  const lanes = sideways
    ? Array.from(event.currentTarget.querySelectorAll<HTMLElement>(".column-cards:has(.card-open)"))
    : []
  const adjacent = lane && sideways ? lanes[lanes.indexOf(lane) + direction] : undefined
  const neighbors = adjacent?.querySelectorAll<HTMLButtonElement>(".card-open")
  const target = sideways
    ? neighbors?.[Math.min(index, neighbors.length - 1)]
    : event.key === "Home"
      ? items[0]
      : event.key === "End"
        ? items.at(-1)
        : items[index + direction]
  event.preventDefault()
  if (!target) return
  target.focus({ preventScroll: true })
  revealIssue(target, adjacent ?? lane ?? event.currentTarget, "instant", board ? event.currentTarget : undefined)
}

function revealIssue(row: HTMLElement, vertical: HTMLElement, behavior: ScrollBehavior, horizontal?: HTMLElement) {
  if (!row.isConnected) return
  const bounds = vertical.getBoundingClientRect()
  const rect = row.getBoundingClientRect()
  const heading = vertical.classList.contains("issue-list")
    ? (row.closest(".list-group")?.querySelector("h2")?.getBoundingClientRect().height ?? 0)
    : 0
  const top = bounds.top + vertical.clientTop + heading
  const bottom =
    bounds.top +
    vertical.clientTop +
    vertical.clientHeight -
    (Number.parseFloat(getComputedStyle(vertical).paddingBottom) || 0)
  const offset =
    rect.top < top || rect.height > bottom - top ? rect.top - top : rect.bottom > bottom ? rect.bottom - bottom : 0
  if (offset) vertical.scrollBy({ top: offset, behavior })
  if (!horizontal) return
  const viewport = horizontal.getBoundingClientRect()
  const column = vertical.parentElement?.getBoundingClientRect() ?? rect
  const left =
    column.left < viewport.left || column.right > viewport.right
      ? column.left - viewport.left - Math.max(0, (viewport.width - column.width) / 2)
      : 0
  if (left) horizontal.scrollBy({ left, behavior })
}
