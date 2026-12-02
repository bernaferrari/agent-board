import { afterAll, beforeAll, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js"
import { ActivityPage, IssueActivity } from "../src/activity"
import { showIssue } from "../src/beads"
import { createServer } from "../src/server"
import { createStore } from "../src/store"
import type { Snapshot } from "../src/types"

const fixture = await mkdtemp(path.join(os.tmpdir(), "agentboard-activity-mcp-"))
const directory = path.join(fixture, "project")
const store = await createStore(path.join(fixture, "data"))
const server = createServer(store, "<!doctype html>", {
  desktopState: path.join(fixture, "missing-desktop-state.json"),
})
const client = new Client({ name: "agentboard-activity-integration", version: "1.0.0" })
const transport = InMemoryTransport.createLinkedPair()
const context = { projectID: "", issueID: "" }

beforeAll(async () => {
  await mkdir(directory)
  const init = Bun.spawn(["bd", "init", "--prefix", "activity", "--skip-agents", "--skip-hooks"], {
    cwd: directory,
    stdout: "ignore",
    stderr: "pipe",
  })
  const [code, error] = await Promise.all([init.exited, new Response(init.stderr).text()])
  if (code !== 0) throw new Error(error)
  context.projectID = (await store.connect(directory)).id
  await server.connect(transport[0])
  await client.connect(transport[1])
  const created = await client.callTool({
    name: "issue_create",
    arguments: { projectID: context.projectID, title: "Activity issue", labels: ["keep-me"], priority: 2 },
  })
  if (created.isError) throw new Error(JSON.stringify(created.content))
  context.issueID = (created.structuredContent as Snapshot).createdIssueID!
}, 60000)

afterAll(async () => {
  await client.close()
  await server.close()
  store.close()
  await Bun.spawn(["bd", "dolt", "stop"], { cwd: directory, stdout: "ignore", stderr: "ignore" }).exited
  await rm(fixture, { recursive: true, force: true })
})

test("MCP exposes model-only reports and read-only activity with honest annotations", async () => {
  const tools = (await client.listTools()).tools
  const record = tools.find((tool) => tool.name === "issue_activity_record")!
  expect(record._meta?.ui).toEqual({ visibility: ["model"] })
  expect(record.annotations).toMatchObject({
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  })
  expect(record.description).toContain("agent-reported")
  expect(tools.find((tool) => tool.name === "issue_activity_read")!.annotations?.readOnlyHint).toBe(true)
})

test("reports persist through MCP retries without changing Beads and reject conflicting retry IDs", async () => {
  const before = await showIssue(directory, context.issueID)
  const args = {
    projectID: context.projectID,
    issueID: context.issueID,
    eventID: "review-1",
    kind: "review",
    summary: "Reviewed the implementation",
    artifacts: [{ title: "Review", url: "/tmp/review.md" }],
  }
  const first = await client.callTool({ name: "issue_activity_record", arguments: args })
  expect(first.isError).not.toBe(true)
  const event = IssueActivity.parse((first.structuredContent as { event: unknown }).event)
  const repeated = await client.callTool({ name: "issue_activity_record", arguments: args })
  expect(repeated.structuredContent).toEqual(first.structuredContent)
  const read = await client.callTool({
    name: "issue_activity_read",
    arguments: { projectID: context.projectID, issueID: context.issueID },
  })
  expect(ActivityPage.parse(read.structuredContent)).toEqual({ events: [event], total: 1, hasMore: false })
  expect(
    (await client.callTool({ name: "issue_activity_record", arguments: { ...args, summary: "Changed report" } }))
      .isError,
  ).toBe(true)
  expect(await showIssue(directory, context.issueID)).toEqual(before)
}, 30000)

test("MCP refuses unknown projects, nonexistent issues and unsafe links before storing activity", async () => {
  const report = {
    projectID: context.projectID,
    issueID: context.issueID,
    eventID: "invalid-report",
    kind: "progress",
    summary: "Working",
  }
  for (const changed of [
    { projectID: crypto.randomUUID() },
    { issueID: "activity-does-not-exist" },
    { chat: { title: "Fake chat", url: "https://chatgpt.com/settings" } },
    { artifacts: [{ title: "Script", url: "javascript:alert(1)" }] },
  ])
    expect(
      (await client.callTool({ name: "issue_activity_record", arguments: { ...report, ...changed } })).isError,
    ).toBe(true)
  expect(
    (
      await client.callTool({
        name: "issue_activity_read",
        arguments: { projectID: context.projectID, issueID: "activity-does-not-exist" },
      })
    ).isError,
  ).toBe(true)
  expect(
    (
      await client.callTool({
        name: "issue_activity_read",
        arguments: { projectID: crypto.randomUUID(), issueID: context.issueID },
      })
    ).isError,
  ).toBe(true)
  expect(store.activity(context.projectID, context.issueID).total).toBe(1)
}, 30000)

test("composer mentions resolve live issue resources and open the exact sheet without modifying issues", async () => {
  const before = await showIssue(directory, context.issueID)
  const opened = await client.callTool({ name: "board_open", arguments: context })
  expect((opened.structuredContent as Snapshot).selectedIssueID).toBe(context.issueID)
  const results = await client.callTool({ name: "search_mentions", arguments: { query: "Activity issue" } })
  expect(results.isError).not.toBe(true)
  const items = (results.structuredContent as { items: { uri: string; name: string; _meta: unknown }[] }).items
  expect(items).toHaveLength(1)
  expect(items[0].name).toBe(context.issueID)
  expect(items[0]._meta).toEqual({
    "openai/preview": { target: { type: "tool", name: "board_open", arguments: context } },
  })
  const resource = await client.readResource({ uri: items[0].uri })
  expect(resource.contents[0].mimeType).toBe("application/json")
  if (!("text" in resource.contents[0])) throw new Error("Expected issue JSON")
  expect(JSON.parse(resource.contents[0].text).issue.id).toBe(context.issueID)
  expect(
    (await client.callTool({ name: "search_mentions", arguments: { query: "no-such-issue" } })).structuredContent,
  ).toEqual({ items: [] })
  expect((await client.callTool({ name: "board_open", arguments: { issueID: context.issueID } })).isError).toBe(true)
  expect(
    (await client.callTool({ name: "board_open", arguments: { ...context, issueID: "activity-missing" } })).isError,
  ).toBe(true)
  expect(await showIssue(directory, context.issueID)).toEqual(before)
}, 30000)
