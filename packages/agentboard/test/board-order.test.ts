import { expect, test } from "bun:test"
import { cardMoveLayout, moveBefore, persistCardMove } from "../src/ui/board-order"
import type { AgentBoardBoard, AgentBoardColumnID, Snapshot } from "../src/types"

test("visual moves preserve hidden siblings, deduplicate and never mutate the previous order", () => {
  const order = ["visible-a", "hidden-a", "visible-b", "hidden-b", "visible-c"]
  expect(moveBefore(order, "visible-c", "visible-b")).toEqual([
    "visible-a",
    "hidden-a",
    "visible-c",
    "visible-b",
    "hidden-b",
  ])
  expect(order).toEqual(["visible-a", "hidden-a", "visible-b", "hidden-b", "visible-c"])
  expect(moveBefore(["a", "b", "a"], "a", "a")).toEqual(["a", "b"])
  expect(moveBefore(["a", "b"], "c", "unknown")).toEqual(["a", "b", "c"])
  expect(moveBefore(["a", "b", "c"], "a")).toEqual(["b", "c", "a"])
})

function board(groups: [AgentBoardColumnID, string[]][], order?: string[]): AgentBoardBoard {
  return {
    project: { id: "project", name: "Project", directory: "/project" },
    generatedAt: 1,
    layout: {
      columns: ["open", "in_progress", "needs_review", "closed", "blocked"],
      cards: order ?? groups.flatMap((group) => group[1]),
    },
    columns: groups.map((group) => ({
      id: group[0],
      title: group[0],
      cards: group[1].map((id) => ({ issue: { id, title: id, raw: {} }, column: group[0] })),
    })),
    graph: { dependencies: [], positions: [] },
  }
}

function workspace(board: AgentBoardBoard): Snapshot {
  return { projects: [board.project], suggestions: [], board }
}

test("cross-lane insertion validates anchors and preserves hidden siblings and newly read issues", () => {
  const previous = board([
    ["open", ["moving", "hidden", "unrelated"]],
    ["in_progress", ["target-a", "target-b"]],
  ])
  const next = board([
    ["open", ["hidden", "unrelated", "fresh"]],
    ["in_progress", ["target-a", "target-b", "moving"]],
  ])
  const input = { board: previous, next, id: "moving", target: "in_progress", sort: "manual" }
  expect(cardMoveLayout({ ...input, before: "target-b" }).cards).toEqual([
    "hidden",
    "unrelated",
    "target-a",
    "moving",
    "target-b",
    "fresh",
  ])
  expect(cardMoveLayout({ ...input, before: "unrelated" }).cards).toEqual([
    "hidden",
    "unrelated",
    "target-a",
    "target-b",
    "moving",
    "fresh",
  ])
  expect(cardMoveLayout({ ...input, before: "missing" }).cards).toEqual([
    "hidden",
    "unrelated",
    "target-a",
    "target-b",
    "moving",
    "fresh",
  ])
  expect(cardMoveLayout({ ...input, before: "moving" }).cards).toContain("moving")
  const deleted = board([
    ["open", ["hidden"]],
    ["in_progress", ["target-a", "target-b", "moving"]],
  ])
  expect(cardMoveLayout({ ...input, next: deleted }).cards).not.toContain("unrelated")
  expect(previous.layout!.cards).toEqual(["moving", "hidden", "unrelated", "target-a", "target-b"])
})

test("empty destination and same-lane visual moves preserve the complete order", async () => {
  const previous = board([
    ["open", ["a", "hidden", "b"]],
    ["in_progress", []],
  ])
  const next = board([
    ["open", ["hidden", "b"]],
    ["in_progress", ["a"]],
  ])
  expect(cardMoveLayout({ board: previous, next, id: "a", target: "in_progress", sort: "manual" }).cards).toEqual([
    "hidden",
    "b",
    "a",
  ])
  const saved: string[][] = []
  const result = await persistCardMove({
    snapshot: workspace(previous),
    id: "b",
    target: "open",
    sort: "manual",
    before: "a",
    updateStatus: async () => {
      throw new Error("Same-lane reorder must not mutate status")
    },
    saveLayout: async (layout) => {
      saved.push(layout.cards)
    },
  })
  expect(result.saved).toBe(true)
  expect(saved).toEqual([["b", "a", "hidden"]])
  expect(result.snapshot.board!.layout!.cards).toEqual(["b", "a", "hidden"])
})

test("a successful status move survives a subsequent failed order save with a precise result", async () => {
  const previous = workspace(
    board([
      ["open", ["moving"]],
      ["in_progress", ["target"]],
    ]),
  )
  const next = workspace(
    board([
      ["open", []],
      ["in_progress", ["target", "moving"]],
    ]),
  )
  const updates: string[][] = []
  const result = await persistCardMove({
    snapshot: previous,
    id: "moving",
    target: "in_progress",
    sort: "manual",
    before: "target",
    updateStatus: async (id, status) => {
      updates.push([id, status])
      return next
    },
    saveLayout: async () => {
      throw new Error("Preference store unavailable")
    },
  })
  expect(updates).toEqual([["moving", "in_progress"]])
  expect(result.saved).toBe(false)
  expect(result.snapshot).toBe(next)
  if (!result.saved) expect(result.error).toContain("Moved to In progress, but the card order could not be saved.")
  expect(previous.board!.columns[0].cards).toHaveLength(1)
})

test("rejected status changes and derived-lane transitions do not save presentation order", async () => {
  const previous = workspace(
    board([
      ["open", ["moving"]],
      ["in_progress", []],
    ]),
  )
  const writes: string[] = []
  const input = {
    snapshot: previous,
    id: "moving",
    sort: "manual",
    updateStatus: async () => {
      throw new Error("Status change rejected")
    },
    saveLayout: async () => {
      writes.push("layout")
    },
  }
  await expect(persistCardMove({ ...input, target: "in_progress" })).rejects.toThrow("Status change rejected")
  await expect(persistCardMove({ ...input, target: "blocked" })).rejects.toThrow("determined by issue data")
  expect(writes).toEqual([])
})

test("a drop previews before network work, preserves labels and reconciles the authoritative result", async () => {
  const previous = workspace(
    board([
      ["open", ["moving", "hidden"]],
      ["needs_review", ["review"]],
    ]),
  )
  const next = workspace(
    board([
      ["open", ["hidden"]],
      ["needs_review", ["review", "moving"]],
    ]),
  )
  previous.board!.columns[0].cards[0].issue.labels = ["keep-me", "agentboard:review"]
  previous.board!.columns[0].cards[0].issue.raw.defer_until = "2099-01-01"
  const previews: Snapshot[] = []
  const steps: string[] = []
  const pending = persistCardMove({
    snapshot: previous,
    id: "moving",
    target: "needs_review",
    sort: "manual",
    before: "review",
    onPreview: (snapshot) => {
      steps.push("preview")
      previews.push(snapshot)
    },
    updateStatus: async () => {
      steps.push("status")
      return next
    },
    saveLayout: async () => {
      steps.push("layout")
    },
  })
  expect(steps).toEqual(["preview", "status"])
  const preview = previews[0].board!
  expect(preview.columns[0].cards.map((card) => card.issue.id)).toEqual(["hidden"])
  expect(preview.layout!.cards).toEqual(["hidden", "moving", "review"])
  const moving = preview.columns.flatMap((column) => column.cards).find((card) => card.issue.id === "moving")!
  expect(moving.column).toBe("needs_review")
  expect(moving.issue.labels).toEqual(["keep-me", "agentboard:review"])
  expect(moving.issue.raw.defer_until).toBe("")
  expect(previous.board!.columns[0].cards.map((card) => card.issue.id)).toEqual(["moving", "hidden"])
  const result = await pending
  expect(steps).toEqual(["preview", "status", "layout"])
  expect(result.saved).toBe(true)
  expect(result.snapshot.board!.columns).toEqual(next.board!.columns)
})

test("a failed same-lane save returns the original snapshot after the optimistic preview", async () => {
  const previous = workspace(board([["open", ["a", "b"]]]))
  const previews: Snapshot[] = []
  const result = await persistCardMove({
    snapshot: previous,
    id: "b",
    target: "open",
    sort: "manual",
    before: "a",
    onPreview: (snapshot) => {
      previews.push(snapshot)
    },
    updateStatus: async () => {
      throw new Error("A visual move must not update status")
    },
    saveLayout: async () => {
      throw new Error("Order save failed")
    },
  })
  expect(previews[0].board!.layout!.cards).toEqual(["b", "a"])
  expect(result.saved).toBe(false)
  expect(result.snapshot).toBe(previous)
  if (!result.saved) expect(result.error).toBe("The card order could not be saved. Order save failed")
})
