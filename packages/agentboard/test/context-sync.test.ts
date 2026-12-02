import { expect, test } from "bun:test"
import { createContextTracker, contextForHost } from "../src/ui/context-sync"

const content = { agentboard: { projectID: "e0c3e51b-0f51-4f48-8b89-4e61d72a72a8", issueID: "board-one" } }

test("basic hosts receive only the context formats they advertise", () => {
  const params = { content: [{ type: "text" as const, text: "Selected issue" }], structuredContent: content }
  expect(contextForHost(params, { text: {} })).toEqual({ content: params.content })
  expect(contextForHost(params, { structuredContent: {} })).toEqual({ structuredContent: content })
  expect(contextForHost(params, { text: {}, structuredContent: {} })).toEqual(params)
  expect(contextForHost(params, {})).toBeUndefined()
  expect(contextForHost(params, undefined)).toBeUndefined()
})

test("own in-flight and acknowledged context echoes cannot navigate to an old selection", async () => {
  const tracker = createContextTracker()
  const pending = Promise.withResolvers<{ updateId: string }>()
  const request = tracker.update(content, () => pending.promise)
  expect(tracker.isOwn({ updateId: "echo-before-ack", structuredContent: content })).toBe(true)
  pending.resolve({ updateId: "ack-one" })
  await request
  expect(tracker.isOwn({ updateId: "ack-one", structuredContent: content })).toBe(true)
  expect(tracker.isOwn({ updateId: "agent-selected-one", structuredContent: content })).toBe(false)
})

test("failed attachment releases the pending selection and leaves later host navigation available", async () => {
  const tracker = createContextTracker()
  await expect(tracker.update(content, () => Promise.reject(new Error("Disconnected")))).rejects.toThrow("Disconnected")
  expect(tracker.isOwn({ updateId: "later-host-selection", structuredContent: content })).toBe(false)
})
