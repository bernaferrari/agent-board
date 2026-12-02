import { afterAll, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import path from "node:path"
import os from "node:os"
import { ActivityInput, activityLink } from "../src/activity"
import { createStore } from "../src/store"

const fixture = await mkdtemp(path.join(os.tmpdir(), "agentboard-activity-"))
afterAll(() => rm(fixture, { recursive: true, force: true }))

test("activity reports are durable, scoped, append-only and retry-idempotent", async () => {
  await mkdir(path.join(fixture, "first", ".beads"), { recursive: true })
  await mkdir(path.join(fixture, "second", ".beads"), { recursive: true })
  const store = await createStore(path.join(fixture, "data"))
  const first = await store.connect(path.join(fixture, "first"))
  const second = await store.connect(path.join(fixture, "second"))
  const input = ActivityInput.parse({
    eventID: "work-1-start",
    kind: "started",
    summary: "Inspecting the issue",
    chat: { title: "Investigation", url: "https://chatgpt.com/c/1234-thread" },
    artifacts: [{ title: "Plan", url: "/Users/example/Plan.md" }],
  })
  const event = store.recordActivity(first.id, "work-1", input)
  expect(event.source).toBe("agent-reported")
  expect(Date.parse(event.recordedAt)).toBeGreaterThan(0)
  expect(store.recordActivity(first.id, "work-1", input)).toEqual(event)
  expect(() => store.recordActivity(first.id, "work-1", { ...input, summary: "Different report" })).toThrow(
    "different report",
  )
  expect(store.activity(first.id, "work-1").total).toBe(1)
  expect(store.activity(first.id, "work-2").events).toEqual([])
  expect(store.activity(second.id, "work-1").events).toEqual([])
  expect(store.recordActivity(second.id, "work-1", input).id).not.toBe(event.id)
  const later = store.recordActivity(first.id, "work-1", { ...input, eventID: "work-1-progress", kind: "progress" })
  store.close()
  const reopened = await createStore(path.join(fixture, "data"))
  expect(reopened.activity(first.id, "work-1")).toEqual({ events: [later, event], total: 2, hasMore: false })
  expect(reopened.recordActivity(first.id, "work-1", input)).toEqual(event)
  reopened.close()
})

test("reading the latest 100 reports discloses older records and never deletes them", async () => {
  const store = await createStore(path.join(fixture, "bounded"))
  const reports = Array.from({ length: 105 }, (_, index) =>
    ActivityInput.parse({ eventID: `event-${index}`, kind: "progress", summary: `Step ${index}` }),
  )
  reports.forEach((input) => store.recordActivity("project", "issue", input))
  const page = store.activity("project", "issue")
  expect(page.events).toHaveLength(100)
  expect(page.total).toBe(105)
  expect(page.hasMore).toBe(true)
  expect(page.events[0].eventID).toBe("event-104")
  expect(page.events.at(-1)?.eventID).toBe("event-5")
  store.recordActivity("project", "issue", reports[0])
  expect(store.activity("project", "issue").total).toBe(105)
  expect(() =>
    store.recordActivity("project", "issue", { ...reports[0], summary: "Conflict after read bound" }),
  ).toThrow()
  store.close()
})

test("chat records require actual conversations and reject credentials, fragments, query strings and other origins", () => {
  const report = { eventID: "event", kind: "started", summary: "Working" }
  for (const url of [
    "https://chatgpt.com/c/thread-id",
    "https://chatgpt.com/g/g-example/c/thread-id",
    "codex://threads/12345678-thread",
  ])
    expect(ActivityInput.safeParse({ ...report, chat: { title: "Chat", url } }).success).toBe(true)
  for (const url of [
    "https://chatgpt.com/",
    "https://chatgpt.com/settings",
    "https://evil.example/c/thread",
    "https://chatgpt.com.evil.example/c/thread",
    "https://user:secret@chatgpt.com/c/thread",
    "https://chatgpt.com/c/thread?token=secret",
    "https://chatgpt.com/c/thread#fragment",
    "https://chatgpt.com:8443/c/thread",
    "codex://threads/thread?token=x",
    "codex://review/thread",
    "javascript:alert(1)",
    "/Users/example/chat.md",
  ])
    expect(ActivityInput.safeParse({ ...report, chat: { title: "Chat", url } }).success).toBe(false)
})

test("artifacts admit HTTPS and absolute local files while refusing executable schemes and credential-bearing links", () => {
  const report = { eventID: "event", kind: "completed", summary: "Finished" }
  for (const url of ["https://example.com/report?q=download", "/Users/example/My report.md", "C:\\Reports\\report.txt"])
    expect(ActivityInput.safeParse({ ...report, artifacts: [{ title: "Report", url }] }).success).toBe(true)
  for (const url of [
    "javascript:alert(1)",
    "data:text/html,test",
    "http://example.com/report",
    "file:///Users/report",
    "https://user:secret@example.com/report",
    "./report.md",
    "//server/share",
    "\\\\server\\share",
    "/tmp/null\0byte",
    "/tmp/line\nbreak",
    "codex://threads/thread",
  ])
    expect(ActivityInput.safeParse({ ...report, artifacts: [{ title: "Report", url }] }).success).toBe(false)
  expect(activityLink("javascript:alert(1)")).toBeUndefined()
  expect(activityLink("codex://threads/thread")).toBe("codex://threads/thread")
  expect(activityLink("https://example.com/report")).toBe("https://example.com/report")
})

test("reports bound event IDs, summaries and artifacts and reject caller-owned timestamps", () => {
  const report = { eventID: "event", kind: "progress", summary: "Progress" }
  for (const changed of [
    { eventID: "x".repeat(121) },
    { eventID: "../event" },
    { summary: " " },
    { summary: "x".repeat(4001) },
    { kind: "running" },
    { recordedAt: "2000-01-01T00:00:00.000Z" },
    { artifacts: Array.from({ length: 21 }, () => ({ title: "Report", url: "/tmp/report" })) },
  ])
    expect(ActivityInput.safeParse({ ...report, ...changed }).success).toBe(false)
})
