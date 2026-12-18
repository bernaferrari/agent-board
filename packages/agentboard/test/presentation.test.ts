import { expect, test } from "bun:test"
import {
  boardGroups,
  orderedBoardGroups,
  selectedCardLimit,
  activeBlockerCounts,
  descriptionPreview,
  epicMembers,
  filterCards,
  formatDate,
  prerequisites,
  priorityLabel,
  projectAction,
  projectChoices,
  statusLabel,
  statusOptions,
  typeLabel,
} from "../src/ui/presentation"
import { planningPrompt, setupPrompt } from "../src/prompts"
import { projectBoard } from "../src/board"
import { normalizeIssue } from "../src/beads"

const board = projectBoard(
  { id: "project", name: "Project", directory: "/project" },
  [
    normalizeIssue({
      id: "work-1",
      title: "Dependent",
      priority: 2,
      notes: "Find me in notes",
      issue_type: "feature",
      dependencies: [
        { depends_on_id: "work-2", type: "blocks" },
        { depends_on_id: "work-3", type: "parent-child" },
      ],
    }),
    normalizeIssue({ id: "work-2", title: "Foundation", priority: 1, issue_type: "task", status: "closed" }),
    normalizeIssue({ id: "work-3", title: "Parent", priority: 3, issue_type: "epic" }),
  ],
  [],
)

test("empty planning requests ask for project suggestions before creating work", () => {
  const suggestion = planningPrompt(board.project, " \n ")
  expect(suggestion).toContain("Suggest useful work for /project")
  expect(suggestion).toContain("current Beads board")
  expect(suggestion).toContain("before creating issues")
  expect(suggestion).not.toContain("Goal:")
  expect(planningPrompt(board.project, "Improve search")).toContain("Goal:\nImprove search")
})

test("only blocking dependencies appear as prerequisites; parent relations stay intact", () => {
  expect(prerequisites(board, "work-1")).toEqual([{ fromIssueID: "work-1", toIssueID: "work-2", type: "blocks" }])
  expect(board.graph.dependencies.find((edge) => edge.type === "parent-child")).toBeDefined()
})

test("search includes notes and filters the entire board before sorting and pagination", () => {
  const cards = board.columns.flatMap((column) => column.cards)
  expect(filterCards(cards, "find me", "all", false, "priority").map((card) => card.issue.id)).toEqual(["work-1"])
  expect(filterCards(cards, "", "all", true, "priority").map((card) => card.issue.id)).toEqual(["work-1", "work-3"])
  expect(filterCards(cards, "", "feature", false, "title").map((card) => card.issue.id)).toEqual(["work-1"])
})

test("blocked grouping is derived, keeps each card once and clears when prerequisites close", () => {
  const waiting = projectBoard(board.project, [
    normalizeIssue({
      id: "dependent",
      title: "Dependent",
      dependencies: [{ depends_on_id: "foundation", type: "blocks" }],
    }),
    normalizeIssue({ id: "foundation", title: "Foundation" }),
    normalizeIssue({ id: "manual", title: "Manually blocked", status: "blocked" }),
    normalizeIssue({
      id: "running",
      title: "Already running",
      status: "in_progress",
      dependencies: [{ depends_on_id: "foundation", type: "blocks" }],
    }),
  ])
  const groups = boardGroups(waiting.columns.flatMap((column) => column.cards))
  expect(groups[0].cards.map((card) => card.issue.id)).toEqual(["dependent", "manual"])
  expect(groups[1].cards.map((card) => card.issue.id)).toEqual(["foundation"])
  expect(groups[2].cards.map((card) => card.issue.id)).toEqual(["running"])
  expect(groups[0].cards.map(statusLabel)).toEqual(["Blocked", "Blocked"])
  expect(groups[1].cards.map(statusLabel)).toEqual(["To do"])
  expect(groups[2].cards.map(statusLabel)).toEqual(["In progress"])
  expect(statusOptions(groups[2].cards[0])).toContainEqual({
    value: "in_progress",
    label: "In progress",
    disabled: true,
  })
  expect(statusOptions(groups[0].cards[0])).toContainEqual({
    value: "in_progress",
    label: "In progress · blocked",
    disabled: true,
  })
  expect(groups.flatMap((group) => group.cards)).toHaveLength(4)
  expect(waiting.columns[0].cards.find((card) => card.issue.id === "dependent")?.column).toBe("open")
  expect(boardGroups(board.columns.flatMap((column) => column.cards))[0].cards).toHaveLength(0)
})

test("epic filtering follows descendants, survives cycles and excludes blocking relations", () => {
  const nested = {
    ...board,
    graph: {
      ...board.graph,
      dependencies: [
        ...board.graph.dependencies,
        { fromIssueID: "child", toIssueID: "work-1", type: "parent-child" },
        { fromIssueID: "work-3", toIssueID: "child", type: "parent-child" },
        { fromIssueID: "unrelated", toIssueID: "work-3", type: "blocks" },
      ],
    },
  }
  expect([...epicMembers(nested, "work-3")].sort()).toEqual(["child", "work-1", "work-3"])
  expect(
    filterCards(
      board.columns.flatMap((column) => column.cards),
      "",
      "all",
      false,
      "title",
      epicMembers(nested, "work-3"),
    ).map((card) => card.issue.id),
  ).toEqual(["work-1", "work-3"])
})

test("sheet metadata survives projection without duplicating raw descriptions and dependencies", () => {
  const projected = projectBoard(board.project, [
    normalizeIssue({
      id: "details",
      title: "Details",
      description: "Description",
      status: "closed",
      acceptance_criteria: "Acceptance",
      design: "Design",
      close_reason: "Verified",
      notes: "Notes",
      dependencies: [],
    }),
  ]).columns[3].cards[0].issue
  expect(projected.raw).toMatchObject({
    acceptance_criteria: "Acceptance",
    design: "Design",
    close_reason: "Verified",
    notes: "Notes",
  })
  expect(projected.raw).not.toHaveProperty("description")
  expect(projected.raw).not.toHaveProperty("dependencies")
  expect(projected.description).toBe("Description")
})

test("desktop order and names survive connected project metadata", () => {
  const result = projectChoices({
    suggestions: [
      { name: "Renamed", directory: "/a", tracker: "missing" },
      { name: "Second", directory: "/b" },
    ],
    projects: [
      { id: "1", name: "a", directory: "/a", tracker: "present" },
      { id: "3", name: "Extra", directory: "/c" },
    ],
    board: null,
  })
  expect(result.map((project) => project.name)).toEqual(["Renamed", "Second", "Extra"])
  expect(result[0].id).toBe("1")
  expect(result[0].tracker).toBe("missing")
})

test("project labels describe actions and invalid metadata has honest fallbacks", () => {
  expect(projectAction("present")).toBe("Open board")
  expect(projectAction("missing")).toBe("Set up board")
  expect(projectAction("unavailable")).toBe("Folder unavailable")
  expect(projectAction("unknown")).toBe("Open board")
  expect(priorityLabel(undefined)).toBe("Unspecified")
  expect(priorityLabel(99)).toBe("Unspecified")
  expect(formatDate("broken")).toBe("Not available")
  expect(formatDate(undefined)).toBe("Not available")
  expect(typeLabel(undefined)).toBe("Unspecified")
})

test("missing types remain filterable without inventing tasks and manual order stays intact", () => {
  const issues = projectBoard(board.project, [
    normalizeIssue({ id: "unknown", title: "Zulu" }),
    normalizeIssue({ id: "task", title: "Alpha", issue_type: "task" }),
  ]).columns.flatMap((column) => column.cards)
  expect(filterCards(issues, "", "unspecified", false, "priority").map((card) => card.issue.id)).toEqual(["unknown"])
  expect(filterCards(issues, "", "task", false, "priority").map((card) => card.issue.id)).toEqual(["task"])
  expect(filterCards(issues.slice().reverse(), "", "all", false, "manual").map((card) => card.issue.id)).toEqual(
    issues
      .slice()
      .reverse()
      .map((card) => card.issue.id),
  )
})

test("card previews omit markup and scripts; setup request quotes paths as data", () => {
  expect(
    descriptionPreview(
      "## Heading\n**Bold** and [a link](https://example.com)\n<script>bad()</script>\n```ts\nconst x = 1\n```",
    ),
  ).toBe("Bold and a link")
  expect(
    descriptionPreview(
      "A [useful link](https://example.com/path_(nested)) and `code`.\n\n| State | Action |\n| --- | --- |\n| Ready | Open |",
    ),
  ).toBe("A useful link and code.")
  expect(
    descriptionPreview("```ts\nconst secret = 1\n```\n\n| State | Action |\n| --- | --- |\n| Ready | Open |"),
  ).toBe("")
  expect(descriptionPreview("## A heading\n\n- Start here\n- Then continue")).toBe("A heading")
  expect(descriptionPreview("Use \\*literal\\* stars &amp; readable text.")).toBe(
    "Use *literal* stars & readable text.",
  )
  expect(setupPrompt('/folder/with "quotes"\nand text')).toContain('"/folder/with \\"quotes\\"\\nand text"')
  expect(setupPrompt("/folder")).toContain("Preserve any existing tracker")
})

test("unrelated issues use a compact grid without stretching dependency placement", async () => {
  const { buildAgentBoardGraph } = await import("../src/ui/graph-state")
  const graph = buildAgentBoardGraph({
    ...board,
    columns: board.columns.map((column) =>
      column.id === "open"
        ? {
            ...column,
            cards: [
              ...column.cards,
              ...Array.from({ length: 8 }, (_, index) => ({
                issue: normalizeIssue({ id: `extra-${index}`, title: `Extra ${index}`, priority: 4 }),
                column: "open" as const,
              })),
            ],
          }
        : column,
    ),
  })
  const extra = graph.nodes.filter((node) => node.id.startsWith("extra-"))
  expect(extra).toHaveLength(8)
  expect(new Set(extra.map((node) => node.x)).size).toBe(3)
  expect(new Set(extra.map((node) => node.y)).size).toBe(3)
  expect(graph.nodes.find((node) => node.id === "work-1")!.x).toBeGreaterThan(
    graph.nodes.find((node) => node.id === "work-2")!.x,
  )
})

test("board and list groups use the same saved lane order including derived lanes", () => {
  const grouping = projectBoard(board.project, [
    normalizeIssue({ id: "waiting", title: "Waiting", status: "blocked" }),
    normalizeIssue({ id: "later", title: "Later", status: "deferred" }),
    normalizeIssue({ id: "custom", title: "Custom", status: "paused" }),
  ])
  const cards = grouping.columns.flatMap((column) => column.cards)
  expect(orderedBoardGroups(cards).map((group) => group.id)).toEqual([
    "open",
    "blocked",
    "in_progress",
    "needs_review",
    "closed",
    "deferred",
    "other",
  ])
  expect(orderedBoardGroups(cards, ["deferred", "closed", "open"]).map((group) => group.id)).toEqual([
    "deferred",
    "closed",
    "open",
    "blocked",
    "in_progress",
    "needs_review",
    "other",
  ])
  expect(boardGroups(cards).map((group) => group.id)).toEqual([
    "blocked",
    "open",
    "in_progress",
    "needs_review",
    "closed",
    "deferred",
    "other",
  ])
})

test("blocker totals count unfinished prerequisites once and exclude parent links and closed issues", () => {
  const cards = board.columns.flatMap((column) => column.cards)
  expect([
    ...activeBlockerCounts(cards, [
      { fromIssueID: "work-1", toIssueID: "work-2", type: "blocks" },
      { fromIssueID: "work-1", toIssueID: "work-3", type: "parent-child" },
      { fromIssueID: "work-1", toIssueID: "missing", type: "blocks" },
      { fromIssueID: "work-1", toIssueID: "missing", type: "blocks" },
      { fromIssueID: "work-1", toIssueID: "work-1", type: "blocks" },
      { fromIssueID: "work-2", toIssueID: "missing", type: "blocks" },
    ]),
  ]).toEqual([["work-1", 1]])
})

test("free-text search includes raw status and the status names shown to users", () => {
  const searchable = projectBoard(board.project, [
    normalizeIssue({ id: "a", title: "Alpha", status: "closed" }),
    normalizeIssue({ id: "b", title: "Beta", status: "needs_review" }),
    normalizeIssue({ id: "c", title: "Gamma", status: "blocked" }),
  ]).columns.flatMap((column) => column.cards)
  expect(filterCards(searchable, "CLOSED", "all", false, "title").map((card) => card.issue.id)).toEqual(["a"])
  expect(filterCards(searchable, "done", "all", false, "title").map((card) => card.issue.id)).toEqual(["a"])
  expect(filterCards(searchable, "in review", "all", false, "title").map((card) => card.issue.id)).toEqual(["b"])
  expect(filterCards(searchable, "blocked", "all", false, "title").map((card) => card.issue.id)).toEqual(["c"])
})

test("issue date formatting accepts seconds, milliseconds, numeric strings, zero and ISO dates", () => {
  const expected = new Date(1_700_000_000_000).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })
  expect(formatDate(1_700_000_000)).toBe(expected)
  expect(formatDate(1_700_000_000_000)).toBe(expected)
  expect(formatDate("1700000000")).toBe(expected)
  expect(formatDate(" 1700000000000 ")).toBe(expected)
  expect(formatDate("2023-11-14T22:13:20Z")).toBe(expected)
  const epoch = new Date(0).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })
  expect(formatDate(0)).toBe(epoch)
  expect(formatDate("0")).toBe(epoch)
  expect(formatDate(-10)).toBe(new Date(-10_000).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }))
  expect(formatDate("2026-13-99T00:00:00Z")).toBe("Not available")
  expect(formatDate("not a date")).toBe("Not available")
  expect(formatDate("  ")).toBe("Not available")
  expect(formatDate(null)).toBe("Not available")
  expect(formatDate(false)).toBe("Not available")
  expect(formatDate(Infinity)).toBe("Not available")
  expect(formatDate(NaN)).toBe("Not available")
  expect(formatDate(1e30)).toBe("Not available")
})

test("selected issues expand a view cap only when they match the current cards", () => {
  const cards = board.columns.flatMap((column) => column.cards)
  expect(cards.map((card) => card.issue.id)).toEqual(["work-1", "work-3", "work-2"])
  expect(selectedCardLimit(cards, 1, "work-2")).toBe(3)
  expect(selectedCardLimit(cards, 1, "work-1")).toBe(1)
  expect(selectedCardLimit(cards, 100, "work-2")).toBe(100)
  expect(selectedCardLimit(cards, 1, "missing")).toBe(1)
  expect(selectedCardLimit(cards, 1)).toBe(1)
  expect(
    selectedCardLimit(
      cards.filter((card) => card.issue.id === "work-1"),
      1,
      "work-2",
    ),
  ).toBe(1)
  expect(selectedCardLimit([], 100, "work-2")).toBe(100)
  expect(selectedCardLimit(cards, 0, "work-1")).toBe(1)
})
