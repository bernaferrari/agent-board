import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rename, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js"
import { createServer } from "../src/server"
import { createStore } from "../src/store"
import { runBd, normalizeIssue } from "../src/beads"
import { projectBoard } from "../src/board"
import { buildAgentBoardGraph } from "../src/ui/graph-state"
import type { BoardLayout, Snapshot } from "../src/types"

const fixture = await mkdtemp(path.join(os.tmpdir(), "agentboard-test-"))
const directory = path.join(fixture, "project")
const store = await createStore(path.join(fixture, "data"))
const server = createServer(store, "<!doctype html><title>AgentBoard</title>", {
  desktopState: path.join(fixture, "missing-desktop-state.json"),
})
const client = new Client({ name: "agentboard-integration", version: "1.0.0" })
const transport = InMemoryTransport.createLinkedPair()

beforeAll(async () => {
  await mkdir(directory)
  const init = Bun.spawn(["bd", "init", "--prefix", "test", "--skip-agents", "--skip-hooks"], {
    cwd: directory,
    stdout: "pipe",
    stderr: "pipe",
  })
  const [code, error] = await Promise.all([init.exited, new Response(init.stderr).text()])
  if (code !== 0) throw new Error(error)
  await server.connect(transport[0])
  await client.connect(transport[1])
}, 60000)

afterAll(async () => {
  await client.close()
  await server.close()
  store.close()
  await Bun.spawn(["bd", "dolt", "stop"], {
    cwd: directory,
    stdout: "ignore",
    stderr: "ignore",
  }).exited
  await rm(fixture, { recursive: true, force: true })
})

async function call<T = Snapshot>(name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: args })
  if (result.isError) throw new Error(JSON.stringify(result.content))
  return result.structuredContent as T
}

describe("local MCP plugin with real Beads", () => {
  test("discovers workspace entrypoints and a fullscreen self-contained resource", async () => {
    const tools = await client.listTools()
    expect(tools.tools.find((tool) => tool.name === "board_open")?._meta?.["openai/ui"]).toEqual({
      entrypoints: [{ type: "global" }, { type: "thread" }],
    })
    const resource = await client.readResource({
      uri: "ui://agent-board/workspace",
    })
    expect(resource.contents[0]._meta?.["openai/ui"]).toEqual({
      preferredDisplayMode: "fullscreen",
      availableDisplayModes: ["fullscreen"],
    })
    expect((await call("board_open")).board).toBeNull()
  })

  test("visual order is scoped, durable and does not alter Beads data", async () => {
    const connected = await call("project_connect", { directory })
    const projectID = connected.board!.project.id
    const layout: BoardLayout = {
      columns: ["closed", "open", "in_progress", "needs_review", "blocked"],
      cards: ["sample", "sample", "hidden"],
    }
    await client.callTool({ name: "board_save_layout", arguments: { projectID, layout } })
    const reloaded = await call("board_read", { projectID })
    expect(reloaded.board!.layout).toEqual({ ...layout, cards: ["sample", "hidden"] })
    expect(reloaded.board!.columns).toEqual(connected.board!.columns)
    const reader = await createStore(path.join(fixture, "data"))
    expect(reader.layout(projectID)).toEqual(reloaded.board!.layout!)
    expect(reader.layout("another-project")).toEqual({ columns: [], cards: [] })
    reader.close()
    const unknown = await client.callTool({
      name: "board_save_layout",
      arguments: { projectID: crypto.randomUUID(), layout },
    })
    expect(unknown.isError).toBe(true)
  })

  test("receipts acknowledge writes and concurrent edits preserve other fields", async () => {
    const projectID = (await call("project_connect", { directory })).board!.project.id
    const created = await call<{ writeCommitted: boolean; createdIssueID: string }>("issue_create", {
      projectID,
      title: "Receipt test",
      receiptOnly: true,
    })
    expect(created).toEqual({ writeCommitted: true, createdIssueID: expect.any(String) })
    const issueID = created.createdIssueID!
    const expected = { title: "Receipt test", description: "", type: "task", priority: 2 }
    await runBd(directory, ["update", issueID, "--description", "Agent edit"])
    expect(
      await call<{ writeCommitted: boolean }>("issue_update", {
        projectID,
        issueID,
        title: "Renamed",
        expected,
        receiptOnly: true,
      }),
    ).toEqual({
      writeCommitted: true,
    })
    const conflict = await client.callTool({
      name: "issue_update",
      arguments: { projectID, issueID, description: "Old draft edit", expected },
    })
    expect(conflict.isError).toBe(true)
    const current = (await call("board_read", { projectID }))
      .board!.columns.flatMap((column) => column.cards)
      .find((card) => card.issue.id === issueID)
    expect(current?.issue).toMatchObject({ title: "Renamed", description: "Agent edit" })
    await call("issue_delete", { projectID, issueID, confirmed: true })
  }, 240000)

  test("connects folders, creates issues, enforces blockers, reviews and closes work", async () => {
    const connected = await call("project_connect", { directory })
    const projectID = connected.board!.project.id
    const duplicate = await call("project_connect", { directory })
    expect(duplicate.projects).toHaveLength(1)
    await call("issue_create", { projectID, title: "Foundation", priority: 1 })
    const created = await call("issue_create", {
      projectID,
      title: "Dependent",
      description: "Acceptance criteria: works after foundation.",
      labels: ["ui", "keep-me"],
    })
    const cards = created.board!.columns.flatMap((column) => column.cards)
    const foundation = cards.find((card) => card.issue.title === "Foundation")!.issue.id
    const dependent = cards.find((card) => card.issue.title === "Dependent")!.issue.id
    expect(created.createdIssueID).toBe(dependent)
    const linked = await call("dependency_update", {
      projectID,
      issueID: dependent,
      dependsOnID: foundation,
      action: "add",
    })
    expect(linked.board!.graph.dependencies).toContainEqual({
      fromIssueID: dependent,
      toIssueID: foundation,
      type: "blocks",
    })
    expect(linked.board!.columns[0].cards.find((card) => card.issue.id === dependent)?.issue.blocked).toBe(true)
    const rejected = await client.callTool({
      name: "issue_update",
      arguments: { projectID, issueID: dependent, status: "in_progress" },
    })
    expect(rejected.isError).toBe(true)
    await call("issue_update", {
      projectID,
      issueID: foundation,
      status: "closed",
    })
    const started = await call("issue_update", {
      projectID,
      issueID: dependent,
      status: "in_progress",
    })
    expect(started.board!.columns[1].cards[0].issue.id).toBe(dependent)
    const review = await call("issue_update", {
      projectID,
      issueID: dependent,
      status: "needs_review",
      notes: "Tests passed.",
    })
    expect(review.board!.columns[2].cards[0].issue.labels).toContain("agentboard:review")
    expect(review.board!.columns[2].cards[0].issue.raw.notes).toBe("Tests passed.")
    const relabeled = await call("issue_update", {
      projectID,
      issueID: dependent,
      addLabels: ["polish"],
      removeLabels: ["ui"],
    })
    expect(relabeled.board!.columns[2].cards[0].issue.labels).toEqual(
      expect.arrayContaining(["keep-me", "polish", "agentboard:review"]),
    )
    expect(relabeled.board!.columns[2].cards[0].issue.labels).not.toContain("ui")
    const invalidLabel = await client.callTool({
      name: "issue_update",
      arguments: { projectID, issueID: dependent, removeLabels: ["agentboard:review"] },
    })
    expect(invalidLabel.isError).toBe(true)
    const context = await client.callTool({
      name: "issue_context",
      arguments: { projectID, issueID: dependent },
    })
    expect((context.structuredContent as Record<string, unknown>)?.prompt).toContain(directory)
    expect((context.structuredContent as Record<string, unknown>)?.prompt).toContain(dependent)
    const discussion = await client.callTool({
      name: "issue_context",
      arguments: { projectID, issueID: dependent, intent: "discuss" },
    })
    const discussionData = discussion.structuredContent as {
      prompt: string
      issue: { status: string; raw: Record<string, unknown> }
    }
    expect(discussionData.issue.raw.id).toBe(dependent)
    expect(discussionData.issue.raw.dependencies).toBeDefined()
    expect(discussionData.prompt).toContain(`Discuss Beads issue ${dependent}`)
    expect(discussionData.prompt).toContain("do not implement changes or change its status unless I ask")
    expect(discussionData.prompt).not.toContain("implement the change, and run the relevant checks")
    expect(discussionData.issue.status).toBe((context.structuredContent as { issue: { status: string } }).issue.status)
    expect((await call("board_read", { projectID })).board!.columns[2].cards[0].issue.id).toBe(dependent)
    const closed = await call("issue_update", {
      projectID,
      issueID: dependent,
      status: "closed",
    })
    expect(closed.board!.columns[3].cards).toHaveLength(2)
    expect(
      closed.board!.columns[3].cards.find((card) => card.issue.id === dependent)?.issue.labels ?? [],
    ).not.toContain("agentboard:review")
    expect(closed.board!.columns[3].cards.find((card) => card.issue.id === dependent)?.issue.labels).toEqual(
      expect.arrayContaining(["keep-me", "polish"]),
    )
    await call("graph_save_positions", {
      projectID,
      positions: [{ issueID: dependent, x: 213_184, y: 350 }],
    })
    expect((await call("board_read", { projectID })).board!.graph.positions).toEqual([
      { issueID: dependent, x: 213_184, y: 350 },
    ])
    const edited = await call("issue_update", {
      projectID,
      issueID: foundation,
      title: "Updated foundation",
      priority: 0,
      type: "chore",
    })
    const updated = edited
      .board!.columns.flatMap((column) => column.cards)
      .find((item) => item.issue.id === foundation)!
    expect(updated.issue.title).toBe("Updated foundation")
    expect(updated.issue.priority).toBe(0)
    expect(updated.issue.raw.issue_type).toBe("chore")
    expect(await runBd(directory, ["list", "--all", "--limit", "0", "--tree=false"])).toHaveLength(2)
  }, 240000)

  test("confirmed app deletion removes one issue and its references without cascading", async () => {
    const projectID = store.list()[0].id
    const target = (await call("issue_create", { projectID, title: "Disposable prerequisite" })).createdIssueID!
    const survivor = (await call("issue_create", { projectID, title: "Retained dependent", labels: ["keep-me"] }))
      .createdIssueID!
    await call("dependency_update", { projectID, issueID: survivor, dependsOnID: target, action: "add" })
    store.savePositions(projectID, [
      { issueID: target, x: 10, y: 20 },
      { issueID: survivor, x: 30, y: 40 },
    ])
    store.saveLayout(projectID, { columns: ["open", "closed"], cards: [target, survivor] })
    store.recordActivity(projectID, target, {
      eventID: "delete-target",
      kind: "progress",
      summary: "Disposable test report",
      artifacts: [],
    })
    store.recordActivity(projectID, survivor, {
      eventID: "retained",
      kind: "progress",
      summary: "Keep this report",
      artifacts: [],
    })
    const before = await call("board_read", { projectID })
    const tool = (await client.listTools()).tools.find((tool) => tool.name === "issue_delete")!
    expect(tool.annotations?.destructiveHint).toBe(true)
    expect(tool.annotations?.readOnlyHint).toBe(false)
    expect(tool._meta?.ui).toMatchObject({ visibility: ["app"] })
    for (const args of [
      { projectID, issueID: target },
      { projectID, issueID: target, confirmed: false },
      { projectID: crypto.randomUUID(), issueID: target, confirmed: true },
      { projectID, issueID: "--help", confirmed: true },
      { projectID, issueID: "test-absent", confirmed: true },
    ]) {
      expect((await client.callTool({ name: "issue_delete", arguments: args })).isError).toBe(true)
    }
    expect((await call("board_read", { projectID })).board!.columns).toEqual(before.board!.columns)
    const deleted = await call("issue_delete", { projectID, issueID: target, confirmed: true })
    const retained = deleted.board!.columns.flatMap((column) => column.cards)
    expect(retained.some((card) => card.issue.id === target)).toBe(false)
    expect(retained.find((card) => card.issue.id === survivor)?.issue.labels).toContain("keep-me")
    expect(retained.find((card) => card.issue.id === survivor)?.issue.status).toBe("open")
    expect(
      deleted.board!.graph.dependencies.some((edge) => edge.fromIssueID === target || edge.toIssueID === target),
    ).toBe(false)
    expect(store.positions(projectID)).toEqual(
      before.board!.graph.positions.filter((position) => position.issueID !== target),
    )
    expect(store.layout(projectID)).toEqual({ columns: ["open", "closed"], cards: [survivor] })
    expect(store.activity(projectID, target).total).toBe(0)
    expect(store.activity(projectID, survivor).total).toBe(1)
    expect(
      (await client.callTool({ name: "issue_delete", arguments: { projectID, issueID: target, confirmed: true } }))
        .isError,
    ).toBe(true)
    expect((await call("board_read", { projectID })).board!.columns).toEqual(deleted.board!.columns)
  }, 240000)

  test("notes preserve scheduled deferral and an explicit status change resumes work", async () => {
    const projectID = store.list()[0].id
    const created = await call("issue_create", { projectID, title: "Deferred work" })
    const issueID = created.createdIssueID!
    await runBd(directory, ["update", issueID, "--status", "deferred", "--defer", "2099-01-01"])
    const edited = await call("issue_update", { projectID, issueID, notes: "Keep the schedule." })
    const deferred = edited.board!.columns.flatMap((column) => column.cards).find((card) => card.issue.id === issueID)!
    expect(deferred.issue.status).toBe("deferred")
    expect(String(deferred.issue.raw.defer_until)).toContain("2099-01-01")
    const resumed = await call("issue_update", { projectID, issueID, status: "open" })
    const ready = resumed.board!.columns.flatMap((column) => column.cards).find((card) => card.issue.id === issueID)!
    expect(ready.issue.status).toBe("open")
    expect(ready.issue.raw.defer_until).toBeUndefined()
    expect(ready.issue.raw.notes).toBe("Keep the schedule.")
  }, 240000)

  test("imports only path choices without connecting or scanning folders", async () => {
    const candidate = path.join(fixture, "not-connected")
    const imported = await call("project_import", { paths: [candidate, candidate, directory] })
    expect(imported.projects).toHaveLength(1)
    expect(imported.suggestions).toHaveLength(2)
    expect(imported.suggestions).toContainEqual({ name: "not-connected", directory: candidate, tracker: "unavailable" })
    const invalid = await client.callTool({ name: "project_import", arguments: { paths: ["relative/folder"] } })
    expect(invalid.isError).toBe(true)
    expect(store.suggestions()).toHaveLength(2)
    expect((await call("board_read")).board!.project.id).toBe(store.selected()!)
    await mkdir(candidate)
    expect((await client.callTool({ name: "project_connect", arguments: { directory: candidate } })).isError).toBe(true)
    expect(store.list()).toHaveLength(1)
    await call("project_import", { paths: [] })
    expect(store.suggestions()).toHaveLength(0)
  })

  test("inspects explicit paths without initializing a tracker or changing the selected project", async () => {
    const candidate = path.join(fixture, "not-connected")
    const selected = store.selected()
    const inspect = async (folder: string) =>
      client.callTool({ name: "project_inspect", arguments: { directory: folder } })
    expect((await inspect(candidate)).structuredContent).toMatchObject({ directory: candidate, tracker: "missing" })
    expect((await inspect(directory)).structuredContent).toMatchObject({ tracker: "present" })
    expect((await inspect(path.join(fixture, "absent"))).structuredContent).toMatchObject({ tracker: "unavailable" })
    expect((await inspect("relative/folder")).isError).toBe(true)
    expect(await Bun.file(path.join(candidate, ".beads/config.yaml")).exists()).toBe(false)
    expect(store.selected()).toBe(selected)
    expect(store.list()).toHaveLength(1)
  })

  test("an unavailable project still opens the picker with a visible error", async () => {
    const project = store.list()[0]
    await rename(directory, `${directory}-offline`)
    const opened = await call("board_open", { projectID: project.id })
    await rename(`${directory}-offline`, directory)
    expect(opened.board).toBeNull()
    expect(opened.projects[0].id).toBe(project.id)
    expect(opened.problem).toBeTruthy()
    expect((await call("board_read", { projectID: project.id })).board!.project.id).toBe(project.id)
  })

  test("rejects relative folders, unregistered projects and CLI option injection", async () => {
    expect(
      (
        await client.callTool({
          name: "project_connect",
          arguments: { directory: "../project" },
        })
      ).isError,
    ).toBe(true)
    expect(
      (
        await client.callTool({
          name: "board_read",
          arguments: { projectID: crypto.randomUUID() },
        })
      ).isError,
    ).toBe(true)
    expect(
      (
        await client.callTool({
          name: "issue_context",
          arguments: { projectID: store.list()[0].id, issueID: "--help" },
        })
      ).isError,
    ).toBe(true)
  })
})

test("graph retains dependency direction and all visible issue statuses", () => {
  const board = projectBoard({ id: crypto.randomUUID(), name: "Project", directory }, [
    normalizeIssue({
      id: "base",
      title: "Base",
      status: "closed",
      priority: 0,
    }),
    normalizeIssue({
      id: "next",
      title: "Next",
      status: "in_progress",
      labels: ["agentboard:review"],
      dependencies: [{ depends_on_id: "base", type: "blocks" }],
    }),
  ])
  const graph = buildAgentBoardGraph(board)
  expect(graph.nodes).toHaveLength(2)
  expect(graph.edges[0].sourceIssueID).toBe("base")
  expect(graph.edges[0].targetIssueID).toBe("next")
  expect(graph.nodes.find((node) => node.id === "base")!.x).toBeLessThan(
    graph.nodes.find((node) => node.id === "next")!.x,
  )
  expect(board.columns[2].cards[0].issue.blocked).toBe(false)
})

test("dependency impact counts each downstream issue once in a diamond", () => {
  const board = projectBoard({ id: crypto.randomUUID(), name: "Project", directory }, [
    normalizeIssue({ id: "base", title: "Base" }),
    normalizeIssue({ id: "left", title: "Left", dependencies: ["base"] }),
    normalizeIssue({ id: "right", title: "Right", dependencies: ["base"] }),
    normalizeIssue({ id: "tip", title: "Tip", dependencies: ["left", "right"] }),
  ])
  const graph = buildAgentBoardGraph(board)
  expect(graph.nodes.find((node) => node.id === "base")?.unblocks).toBe(3)
})
