import { expect, test } from "bun:test"
import { dependenciesFromRawIssues, normalizeIssue } from "../src/beads"
import { projectBoard } from "../src/board"
import { epicMembers } from "../src/ui/presentation"

test("legacy parent aliases survive the compact board projection as parent links", () => {
  for (const key of ["parent", "parent_id", "parent_issue", "parent_issue_id", "epic", "epic_id"]) {
    const board = projectBoard({ id: "project", name: "Project", directory: "/project" }, [
      normalizeIssue({ id: "epic", title: "Epic", issue_type: "epic" }),
      normalizeIssue({ id: "child", title: "Child", [key]: "epic" }),
    ])
    expect(board.graph.dependencies).toEqual([{ fromIssueID: "child", toIssueID: "epic", type: "parent-child" }])
    expect(epicMembers(board, "epic").has("child")).toBe(true)
    expect(
      board.columns.flatMap((column) => column.cards).find((card) => card.issue.id === "child")?.issue.blocked,
    ).toBe(false)
  }
})

test("explicit child aliases accept strings and ID objects without duplicate/self links", () => {
  for (const key of ["children", "child_ids", "child_issue_ids", "subtasks", "subtask_ids"]) {
    expect(
      dependenciesFromRawIssues([
        normalizeIssue({
          id: "epic",
          title: "Epic",
          [key]: ["child", { id: "child" }, { id: "other" }, "epic", "", null, 42],
        }),
        normalizeIssue({
          id: "child",
          title: "Child",
          dependencies: [{ depends_on_id: "epic", type: "parent-child" }],
        }),
      ]),
    ).toEqual([
      { fromIssueID: "child", toIssueID: "epic", type: "parent-child" },
      { fromIssueID: "other", toIssueID: "epic", type: "parent-child" },
    ])
  }
})

test("generic dependents do not create a false epic hierarchy", () => {
  expect(dependenciesFromRawIssues([normalizeIssue({ id: "base", title: "Base", dependents: ["work"] })])).toEqual([])
})
