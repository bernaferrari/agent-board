import { describe, expect, test } from "bun:test"
import { McpError } from "@modelcontextprotocol/sdk/types.js"
import { deliverChatMessage } from "../src/ui/chat-handoff"

describe("chat handoff outcome", () => {
  test("declined host confirmation is cancellation, including protocol prefixes", async () => {
    for (const message of [
      "Follow-up message was not confirmed",
      "MCP error -32000: Follow-up message was not confirmed",
    ]) {
      expect(
        await deliverChatMessage(async () => {
          throw new McpError(-32000, message)
        }),
      ).toBe("cancelled")
    }
  })
  test("accepted message reports delivery", async () => {
    expect(await deliverChatMessage(async () => ({}))).toBe("sent")
  })
  test("connection closure and other protocol failures still reject", async () => {
    const failures = [
      new McpError(-32000, "Connection closed"),
      new McpError(-32001, "Follow-up message was not confirmed"),
      new Error("Follow-up message was not confirmed"),
    ]
    for (const failure of failures) {
      await expect(
        deliverChatMessage(async () => {
          throw failure
        }),
      ).rejects.toBe(failure)
    }
  })
  test("host delivery failure remains actionable", async () => {
    await expect(deliverChatMessage(async () => ({ isError: true }))).rejects.toThrow(
      "ChatGPT did not accept the request",
    )
  })
})
