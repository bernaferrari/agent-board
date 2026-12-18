import { expect, test } from "bun:test"
import { projectBoard } from "../src/board"
import { normalizeIssue } from "../src/beads"
import { buildAgentBoardGraph, graphDragUpdate, graphScopeCards, graphScopeNodes } from "../src/ui/graph-state"
import { filterCards, boardGroups, statusLabel, statusOptions } from "../src/ui/presentation"

const project = { id: "graph", name: "Graph", directory: "/graph" }

test("unfinished graph scope hides completed nodes after calculating their full impact", () => {
  const graph = buildAgentBoardGraph(
    projectBoard(project, [
      normalizeIssue({ id: "todo", title: "To do" }),
      normalizeIssue({ id: "running", title: "Running", status: "in_progress", dependencies: ["todo"] }),
      normalizeIssue({ id: "waiting", title: "Waiting", dependencies: ["todo"] }),
      normalizeIssue({ id: "deferred", title: "Deferred", status: "deferred" }),
      normalizeIssue({ id: "done", title: "Done", status: "closed" }),
    ]),
  )
  expect(
    graphScopeNodes(graph.nodes, "unfinished")
      .map((node) => node.id)
      .sort(),
  ).toEqual(["deferred", "running", "todo", "waiting"])
  expect(graphScopeNodes(graph.nodes, "all")).toEqual(graph.nodes)
  expect(graphScopeNodes(graph.nodes, "critical")).toEqual(graph.nodes.filter((node) => node.critical))
  expect(graphScopeNodes(graph.nodes, "unfinished").find((node) => node.id === "todo")).toBe(
    graph.nodes.find((node) => node.id === "todo"),
  )
})

test("node drag click suppression uses the original screen-axis threshold at every zoom", () => {
  for (const zoom of [0.1, 0.5, 1, 1.5]) {
    const input = {
      start: { x: 100, y: 100 },
      canvas: { x: 0, y: 0 },
      zoom,
      grab: { x: 0, y: 0 },
      moved: false,
    }
    expect(graphDragUpdate({ ...input, point: { x: 103, y: 103 } }).moved).toBe(false)
    expect(graphDragUpdate({ ...input, point: { x: 103.1, y: 100 } }).moved).toBe(true)
    expect(graphDragUpdate({ ...input, point: { x: 100, y: 96.9 } }).moved).toBe(true)
    expect(graphDragUpdate({ ...input, point: input.start, moved: true }).moved).toBe(true)
  }
})

test("node drag preserves its grabbed world point through scroll and zoom changes", () => {
  const input = {
    start: { x: 160, y: 150 },
    point: { x: 160, y: 150 },
    canvas: { x: 40, y: 30 },
    zoom: 0.5,
    grab: { x: 40, y: 20 },
    moved: false,
  }
  expect(graphDragUpdate(input)).toEqual({ x: 200, y: 220, moved: false })
  // Scrolling moves the canvas origin even when the pointer does not move.
  expect(graphDragUpdate({ ...input, canvas: { x: 20, y: 0 } })).toEqual({ x: 240, y: 280, moved: false })
  expect(graphDragUpdate({ ...input, zoom: 1 })).toEqual({ x: 80, y: 100, moved: false })
  expect(graphDragUpdate({ ...input, point: { x: 161, y: 151 } })).toEqual({ x: 202, y: 222, moved: false })
  expect(graphDragUpdate({ ...input, point: { x: -100, y: -100 } })).toEqual({ x: 0, y: 0, moved: true })
})

test("connected graph scope includes visible relationship endpoints and honors an empty result", () => {
  const board = projectBoard(project, [
    normalizeIssue({ id: "parent", title: "Parent" }),
    normalizeIssue({ id: "child", title: "Child", dependencies: [{ depends_on_id: "parent", type: "parent-child" }] }),
    normalizeIssue({ id: "related", title: "Related", dependencies: [{ depends_on_id: "child", type: "related" }] }),
    normalizeIssue({ id: "unrelated", title: "Unrelated" }),
    normalizeIssue({ id: "external", title: "External", dependencies: ["outside"] }),
  ])
  const cards = board.columns.flatMap((column) => column.cards)
  expect(graphScopeCards(cards, board.graph.dependencies, true).map((card) => card.issue.id)).toEqual([
    "parent",
    "child",
    "related",
  ])
  expect(graphScopeCards(cards, [], true)).toEqual([])
  expect(graphScopeCards(cards, [], false)).toBe(cards)
  expect(
    graphScopeCards(
      cards.filter((card) => card.issue.id === "child"),
      board.graph.dependencies,
      true,
    ),
  ).toEqual([])
})

test("workflow filters distinguish ready, manually blocked, waiting, review and deferred work", () => {
  const board = projectBoard(project, [
    normalizeIssue({ id: "ready", title: "Ready", dependencies: ["done"] }),
    normalizeIssue({ id: "waiting", title: "Waiting", dependencies: ["ready"] }),
    normalizeIssue({ id: "missing", title: "Missing prerequisite", dependencies: ["outside"] }),
    normalizeIssue({ id: "manual", title: "Manually blocked", status: "blocked" }),
    normalizeIssue({ id: "deferred", title: "Deferred", status: "deferred", labels: ["agentboard:review"] }),
    normalizeIssue({ id: "scheduled", title: "Scheduled", status: "open", defer_until: "2099-01-01T00:00:00Z" }),
    normalizeIssue({ id: "hooked", title: "Hooked", status: "hooked", labels: ["agentboard:review"] }),
    normalizeIssue({ id: "review", title: "Review", status: "in_progress", labels: ["agentboard:review"] }),
    normalizeIssue({ id: "running", title: "Running", status: "in_progress", dependencies: ["ready"] }),
    normalizeIssue({ id: "done", title: "Done", status: "closed" }),
  ])
  const cards = board.columns.flatMap((column) => column.cards)
  const ids = (workflow: string) =>
    filterCards(cards, "", "all", false, "title", undefined, workflow).map((card) => card.issue.id)
  expect(ids("ready")).toEqual(["ready"])
  expect(ids("blocked")).toEqual(["manual", "missing", "running", "waiting"])
  expect(ids("needs_review")).toEqual(["review"])
  expect(ids("closed")).toEqual(["done"])
  expect(ids("active")).not.toContain("done")
  expect(ids("deferred")).toEqual(["deferred", "scheduled"])
  expect(ids("other")).toEqual(["hooked"])
  const groups = boardGroups(cards)
  expect(groups.find((group) => group.id === "open")?.cards.map((card) => card.issue.id)).toEqual(["ready"])
  expect(groups.find((group) => group.id === "other")?.cards.map(statusLabel)).toEqual(["Hooked"])
  const scheduled = cards.find((card) => card.issue.id === "scheduled")!
  expect(scheduled.issue.raw.defer_until).toBe("2099-01-01T00:00:00Z")
  expect(statusOptions(scheduled)[0]).toEqual({ value: "current", label: "Deferred", disabled: true })
  expect(statusOptions(scheduled).find((option) => option.value === "open")?.label).toBe("To do")
  expect(groups.flatMap((group) => group.cards)).toHaveLength(cards.length)
  expect(filterCards(cards, "waiting", "all", false, "title", new Set(["ready"]), "blocked")).toHaveLength(0)
})

test("cyclic imports form a bounded layer with prerequisites before it and dependents after it", () => {
  const board = projectBoard(project, [
    normalizeIssue({ id: "root", title: "Root" }),
    normalizeIssue({ id: "a", title: "A", dependencies: ["root", "b"] }),
    normalizeIssue({ id: "b", title: "B", dependencies: ["a"] }),
    normalizeIssue({ id: "tail", title: "Tail", dependencies: ["b"] }),
  ])
  const graph = buildAgentBoardGraph(board)
  expect(graph.nodes.find((node) => node.id === "root")?.depth).toBe(0)
  expect(graph.nodes.find((node) => node.id === "a")?.depth).toBe(1)
  expect(graph.nodes.find((node) => node.id === "b")?.depth).toBe(1)
  expect(graph.nodes.find((node) => node.id === "tail")?.depth).toBe(2)
  expect(graph.edges).toHaveLength(4)
  expect(graph.width).toBeLessThan(1800)
  expect(new Set(graph.nodes.map((node) => `${node.x}:${node.y}`)).size).toBe(4)
})

test("graph impact counts unfinished downstream work without claiming resolved prerequisites block it", () => {
  const board = projectBoard(project, [
    normalizeIssue({ id: "root", title: "Root" }),
    normalizeIssue({ id: "done", title: "Done", status: "closed", dependencies: ["root"] }),
    normalizeIssue({ id: "released", title: "Released", dependencies: ["done"] }),
    normalizeIssue({ id: "waiting", title: "Waiting", dependencies: ["root"] }),
    normalizeIssue({ id: "tip", title: "Tip", dependencies: ["waiting"] }),
  ])
  const graph = buildAgentBoardGraph(board)
  expect(graph.nodes.find((node) => node.id === "done")?.card.issue.blocked).toBe(false)
  expect(graph.nodes.find((node) => node.id === "root")?.unblocks).toBe(2)
  expect(graph.nodes.find((node) => node.id === "done")?.unblocks).toBe(0)
  expect(graph.nodes.find((node) => node.id === "released")?.blockedBy).toBe(0)
  expect(graph.nodes.find((node) => node.id === "waiting")?.blockedBy).toBe(1)
  const focused = buildAgentBoardGraph(board, "Waiting")
  expect(focused.nodes).toHaveLength(1)
  expect(focused.nodes[0].blockedBy).toBe(1)
  expect(focused.nodes[0].unblocks).toBe(1)
})

test("related links remain visible without introducing false prerequisite depth", () => {
  const graph = buildAgentBoardGraph(
    projectBoard(project, [
      normalizeIssue({ id: "a", title: "A", dependencies: [{ depends_on_id: "b", type: "related" }] }),
      normalizeIssue({ id: "b", title: "B", dependencies: [{ depends_on_id: "a", type: "related" }] }),
    ]),
  )
  expect(graph.nodes.map((node) => node.depth)).toEqual([0, 0])
  expect(graph.nodes.map((node) => node.blockedBy)).toEqual([0, 0])
  expect(graph.edges).toHaveLength(2)
})

test("graph scopes and impact include every issue on a large board", () => {
  const board = projectBoard(project, [
    ...Array.from({ length: 205 }, (_, i) => normalizeIssue({ id: "single-" + i, title: "Unrelated" })),
    normalizeIssue({ id: "start", title: "Start" }),
    normalizeIssue({ id: "middle", title: "Middle", dependencies: ["start"] }),
    normalizeIssue({ id: "end", title: "End", dependencies: ["middle"] }),
  ])
  const cards = board.columns
    .flatMap((column) => column.cards)
    .sort((a, b) => Number(b.issue.id.startsWith("single")) - Number(a.issue.id.startsWith("single")))
  const graph = (scope: string) => buildAgentBoardGraph(board, "", { cards, scope })
  expect(graph("all").nodes).toHaveLength(208)
  expect(graph("all").edges).toHaveLength(2)
  expect(graph("dependencies").nodes.map((node) => node.id)).toEqual(["start", "middle", "end"])
  expect(graph("critical").nodes.map((node) => node.id)).toEqual(["start"])
  const filtered = buildAgentBoardGraph(board, "", {
    cards: cards.filter((card) => card.issue.id === "start"),
    scope: "critical",
  })
  expect(filtered.nodes[0]?.unblocks).toBe(2)
})
