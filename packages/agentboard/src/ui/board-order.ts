import { REVIEW_LABEL, Status } from "../types"
import type { AgentBoardBoard, AgentBoardColumnID, BoardLayout, Snapshot } from "../types"
import { boardGroups, extraStatus, filterCards, isDeferred, TITLES } from "./presentation"

export function moveBefore(values: string[], id: string, before?: string) {
  const order = [...new Set(values)]
  if (id === before) return order
  const rest = order.filter((value) => value !== id)
  const index = before ? rest.indexOf(before) : -1
  return [...rest.slice(0, index < 0 ? rest.length : index), id, ...rest.slice(index < 0 ? rest.length : index)]
}

export function cardMoveLayout(input: {
  board: AgentBoardBoard
  next: AgentBoardBoard
  id: string
  target: string
  sort: string
  before?: string
}): BoardLayout {
  const cards = input.next.columns.flatMap((column) => column.cards)
  const existing = new Set(cards.map((card) => card.issue.id))
  const sorted = filterCards(
    input.board.columns.flatMap((column) => column.cards),
    "",
    "all",
    false,
    input.sort,
  )
  const ranks = new Map((input.board.layout?.cards ?? []).map((id, index) => [id, index]))
  if (input.sort === "manual")
    sorted.sort((a, b) => (ranks.get(a.issue.id) ?? ranks.size) - (ranks.get(b.issue.id) ?? ranks.size))
  const known = new Set(sorted.map((card) => card.issue.id))
  const order = [
    ...sorted.map((card) => card.issue.id),
    ...cards.filter((card) => !known.has(card.issue.id)).map((card) => card.issue.id),
  ].filter((id) => id !== input.id && existing.has(id))
  const targetIDs = new Set(
    boardGroups(cards)
      .find((group) => group.id === input.target)
      ?.cards.map((card) => card.issue.id),
  )
  const last = order.filter((id) => targetIDs.has(id)).at(-1)
  // A stale hover anchor from another lane must never decide the insertion point.
  const before =
    input.before && input.before !== input.id && targetIDs.has(input.before)
      ? input.before
      : last
        ? order[order.indexOf(last) + 1]
        : undefined
  return { columns: input.board.layout?.columns ?? [], cards: moveBefore(order, input.id, before) }
}

export async function persistCardMove(input: {
  snapshot: Snapshot
  id: string
  target: string
  sort: string
  before?: string
  updateStatus: (id: string, status: AgentBoardColumnID) => Promise<Snapshot>
  saveLayout: (layout: BoardLayout) => Promise<unknown>
  onPreview?: (snapshot: Snapshot) => void
}) {
  const board = input.snapshot.board
  if (!board) throw new Error("Open a project board before moving an issue.")
  const cards = board.columns.flatMap((column) => column.cards)
  const moving = cards.find((card) => card.issue.id === input.id)
  if (!moving) throw new Error("This issue no longer exists. Refresh the board.")
  const status = Status.safeParse(input.target)
  const group = boardGroups(cards).find((group) => group.cards.some((card) => card.issue.id === input.id))
  if (!status.success && group?.id !== input.target)
    throw new Error("This lane is determined by issue data. Choose a workflow status instead.")
  if (input.target === "open" && moving.issue.blocked && moving.issue.status !== "blocked")
    throw new Error("Finish this issue’s blockers first. It stays in Blocked until they are done.")
  if (input.target === "in_progress" && moving.issue.blocked)
    throw new Error("Resolve this issue’s blockers before starting work.")
  const changed =
    status.success &&
    (moving.column !== status.data || isDeferred(moving) || extraStatus(moving) || moving.issue.status === "blocked")
  if (input.onPreview) {
    const labels = [
      ...(moving.issue.labels ?? []).filter((label) => label !== REVIEW_LABEL),
      ...(input.target === "needs_review" ? [REVIEW_LABEL] : []),
    ]
    const nextStatus = input.target === "needs_review" ? "in_progress" : input.target
    const preview =
      changed && status.success
        ? {
            ...board,
            columns: board.columns.map((column) => ({
              ...column,
              cards: [
                ...column.cards.filter((card) => card.issue.id !== input.id),
                ...(column.id === status.data
                  ? [
                      {
                        ...moving,
                        column: status.data,
                        issue: {
                          ...moving.issue,
                          status: nextStatus,
                          labels,
                          raw: { ...moving.issue.raw, status: nextStatus, labels, defer_until: "" },
                        },
                      },
                    ]
                  : []),
              ],
            })),
          }
        : board
    input.onPreview({
      ...input.snapshot,
      board: {
        ...preview,
        layout: cardMoveLayout({
          board,
          next: preview,
          id: input.id,
          target: input.target,
          sort: input.sort,
          before: input.before,
        }),
      },
    })
  }
  const next = changed && status.success ? await input.updateStatus(input.id, status.data) : input.snapshot
  if (next.writeCommitted && !next.board)
    return {
      snapshot: next,
      saved: false as const,
      error: next.problem ?? "Issue moved. Refresh the board to reorder it.",
    }
  if (!next.board || next.board.project.id !== board.project.id)
    throw new Error("The move did not return this project’s board. Refresh before trying again.")
  const layout = cardMoveLayout({
    board,
    next: next.board,
    id: input.id,
    target: input.target,
    sort: input.sort,
    before: input.before,
  })
  return input
    .saveLayout(layout)
    .then(() => ({ snapshot: { ...next, board: { ...next.board!, layout } }, saved: true as const }))
    .catch((cause: unknown) => ({
      snapshot: next,
      saved: false as const,
      error: `${changed && status.success ? `Moved to ${TITLES[status.data]}, but the card order could not be saved.` : "The card order could not be saved."} ${cause instanceof Error ? cause.message : String(cause)}`,
    }))
}
