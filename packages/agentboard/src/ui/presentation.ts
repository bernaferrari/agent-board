import type {
  AgentBoardBoard,
  AgentBoardCard,
  AgentBoardDependency,
  BoardLayout,
  Snapshot,
  TrackerStatus,
} from "../types"
import { Status } from "../types"
import { unified } from "unified"
import remarkParse from "remark-parse"
import remarkGfm from "remark-gfm"
import { toString } from "mdast-util-to-string"

const previewParser = unified().use(remarkParse).use(remarkGfm)

export const TITLES = { open: "To do", in_progress: "In progress", needs_review: "In review", closed: "Done" }
export const WORKFLOWS = [
  { value: "all", label: "All issues" },
  { value: "active", label: "Unfinished" },
  { value: "ready", label: "Ready to start" },
  { value: "blocked", label: "Blocked" },
  { value: "in_progress", label: "In progress" },
  { value: "needs_review", label: "In review" },
  { value: "deferred", label: "Deferred" },
  { value: "other", label: "Other statuses" },
  { value: "closed", label: "Done" },
]
export const statusLabel = (card: AgentBoardCard) =>
  isDeferred(card)
    ? "Deferred"
    : extraStatus(card)
      ? typeLabel(card.issue.status)
      : card.column === "open" && card.issue.blocked
        ? "Blocked"
        : TITLES[card.column]
export const isDeferred = (card: AgentBoardCard) =>
  card.column !== "closed" &&
  (card.issue.status === "deferred" ||
    (card.column === "open" && Date.parse(String(card.issue.raw.defer_until ?? "")) > Date.now()))
export const extraStatus = (card: AgentBoardCard) =>
  !!card.issue.status && !["open", "blocked", ...Status.options].includes(card.issue.status)

export function statusOptions(card: AgentBoardCard) {
  return [
    ...(isDeferred(card) || extraStatus(card) ? [{ value: "current", label: statusLabel(card), disabled: true }] : []),
    ...Status.options.map((value) => ({
      value,
      label:
        value === "in_progress" && card.issue.blocked && card.column !== value
          ? "In progress · blocked"
          : value === card.column && !isDeferred(card) && !extraStatus(card)
            ? statusLabel(card)
            : TITLES[value],
      disabled: value === "in_progress" && !!card.issue.blocked,
    })),
  ]
}
export const PRIORITIES = ["Urgent", "High", "Normal", "Low", "Backlog"]
export const priorityLabel = (value: unknown) =>
  value === undefined || value === null || value === "" ? "Unspecified" : (PRIORITIES[Number(value)] ?? "Unspecified")
export const priorityText = (value: unknown) =>
  priorityLabel(value) === "Unspecified" ? "Unspecified" : `P${Number(value)} · ${priorityLabel(value)}`
export const typeLabel = (value: unknown) => {
  const text = String(value || "unspecified").replaceAll("_", " ")
  return text.charAt(0).toUpperCase() + text.slice(1)
}
export const projectAction = (state?: TrackerStatus) =>
  state === "missing" ? "Set up board" : state === "unavailable" ? "Folder unavailable" : "Open board"

export function projectChoices(snapshot: Snapshot) {
  const connected = new Map(snapshot.projects.map((item) => [item.directory, item]))
  const desktopPaths = new Set(snapshot.suggestions.map((item) => item.directory))
  return [
    ...snapshot.suggestions.map((item) => ({ ...connected.get(item.directory), ...item })),
    ...snapshot.projects.filter((item) => !desktopPaths.has(item.directory)),
  ]
}

export function filterCards(
  cards: AgentBoardCard[],
  query: string,
  type: string,
  hideDone: boolean,
  sort: string,
  members?: Set<string>,
  workflow = "all",
) {
  const needle = query.trim().toLowerCase()
  return cards
    .filter(
      (card) =>
        (!needle ||
          [
            card.issue.id,
            card.issue.title,
            card.issue.description,
            card.issue.status,
            statusLabel(card),
            card.issue.raw.notes,
            ...(card.issue.labels ?? []),
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .includes(needle)) &&
        (type === "all" || (String(card.issue.raw.issue_type ?? "") || "unspecified") === type) &&
        (!hideDone || card.column !== "closed") &&
        matchesWorkflow(card, workflow) &&
        (!members || members.has(card.issue.id)),
    )
    .sort((a, b) =>
      sort === "manual"
        ? 0
        : sort === "title"
          ? a.issue.title.localeCompare(b.issue.title)
          : sort === "updated"
            ? String(b.issue.raw.updated_at ?? "").localeCompare(String(a.issue.raw.updated_at ?? ""))
            : Number(a.issue.priority ?? 2) - Number(b.issue.priority ?? 2) ||
              a.issue.title.localeCompare(b.issue.title),
    )
}

export function matchesWorkflow(card: AgentBoardCard, workflow: string) {
  if (workflow === "all") return true
  if (workflow === "active") return card.column !== "closed"
  if (workflow === "ready")
    return (
      card.column === "open" &&
      !card.issue.blocked &&
      !isDeferred(card) &&
      (!card.issue.status || card.issue.status === "open")
    )
  if (workflow === "deferred") return isDeferred(card)
  if (workflow === "other") return extraStatus(card) && !isDeferred(card)
  if (workflow === "blocked") return card.column !== "closed" && card.issue.blocked
  return !isDeferred(card) && !extraStatus(card) && card.column === workflow
}

export function prerequisites(board: AgentBoardBoard, id: string) {
  return board.graph.dependencies.filter((edge) => edge.fromIssueID === id && edge.type === "blocks")
}

export function formatDate(value: unknown) {
  if ((typeof value !== "string" && typeof value !== "number") || (typeof value === "string" && !value.trim()))
    return "Not available"
  const numeric = Number(value)
  const timestamp = Number.isFinite(numeric)
    ? Math.abs(numeric) > 10_000_000_000
      ? numeric
      : numeric * 1000
    : typeof value === "string"
      ? Date.parse(value)
      : NaN
  const date = new Date(timestamp)
  return Number.isNaN(date.getTime())
    ? "Not available"
    : date.toLocaleString([], { dateStyle: "medium", timeStyle: "short" })
}

export function descriptionPreview(value = "") {
  const nodes = previewParser.parse(value.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "")).children
  const prose = nodes.find((node) => node.type === "paragraph")
  const fallback = nodes.find((node) => node.type === "list" || node.type === "blockquote" || node.type === "heading")
  if (!prose && !fallback) return ""
  return toString(prose ?? fallback, { includeHtml: false, includeImageAlt: false })
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240)
}

export function boardGroups(cards: AgentBoardCard[]) {
  const workflow = cards.filter((card) => !isDeferred(card) && !extraStatus(card))
  return [
    {
      id: "blocked" as const,
      title: "Blocked",
      cards: workflow.filter((card) => card.column === "open" && card.issue.blocked),
    },
    ...Object.entries(TITLES).map(([id, title]) => ({
      id: id as AgentBoardCard["column"],
      title,
      cards: workflow.filter((card) => card.column === id && (id !== "open" || !card.issue.blocked)),
    })),
    { id: "deferred" as const, title: "Deferred", cards: cards.filter(isDeferred) },
    {
      id: "other" as const,
      title: "Other statuses",
      cards: cards.filter((card) => extraStatus(card) && !isDeferred(card)),
    },
  ].filter((group) => (group.id !== "deferred" && group.id !== "other") || group.cards.length > 0)
}

export function selectedCardLimit(cards: AgentBoardCard[], limit: number, selectedID?: string) {
  return Math.max(limit, selectedID ? cards.findIndex((card) => card.issue.id === selectedID) + 1 : 0)
}

export function orderedBoardGroups(cards: AgentBoardCard[], columns?: BoardLayout["columns"]) {
  const groups = boardGroups(cards)
  const order = columns ?? ["open", "blocked", "in_progress", "needs_review", "closed", "deferred", "other"]
  const fallback = new Map(groups.map((group, index) => [group.id, index]))
  return groups.sort(
    (a, b) =>
      (order.includes(a.id) ? order.indexOf(a.id) : order.length + fallback.get(a.id)!) -
      (order.includes(b.id) ? order.indexOf(b.id) : order.length + fallback.get(b.id)!),
  )
}

export function activeBlockerCounts(cards: AgentBoardCard[], dependencies: AgentBoardDependency[]) {
  const closed = new Set(cards.filter((card) => card.column === "closed").map((card) => card.issue.id))
  const blockers = new Map<string, Set<string>>()
  dependencies.forEach((edge) => {
    if (
      edge.type !== "blocks" ||
      edge.fromIssueID === edge.toIssueID ||
      closed.has(edge.fromIssueID) ||
      closed.has(edge.toIssueID)
    )
      return
    if (!blockers.has(edge.fromIssueID)) blockers.set(edge.fromIssueID, new Set())
    blockers.get(edge.fromIssueID)!.add(edge.toIssueID)
  })
  return new Map([...blockers].map(([id, values]) => [id, values.size]))
}

export function epicMembers(board: AgentBoardBoard, id: string) {
  const children = new Map<string, string[]>()
  board.graph.dependencies.forEach((edge) => {
    if (edge.type !== "parent-child") return
    if (!children.has(edge.toIssueID)) children.set(edge.toIssueID, [])
    children.get(edge.toIssueID)!.push(edge.fromIssueID)
  })
  const members = new Set<string>()
  const pending = [id]
  while (pending.length) {
    const current = pending.pop()!
    if (members.has(current)) continue
    members.add(current)
    pending.push(...(children.get(current) ?? []))
  }
  return members
}
