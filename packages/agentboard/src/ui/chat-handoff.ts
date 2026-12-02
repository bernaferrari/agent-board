export async function deliverChatMessage(deliver: () => Promise<{ isError?: boolean }>) {
  const result = await deliver().catch((cause: unknown) => {
    // The desktop host reports declined confirmation as an MCP rejection. Other
    // -32000 failures (including connection closure) must still reach the UI.
    if (
      cause instanceof Error &&
      "code" in cause &&
      cause.code === -32000 &&
      cause.message.replace(/^(?:MCP error -32000: )+/, "") === "Follow-up message was not confirmed"
    )
      return undefined
    throw cause
  })
  if (!result) return "cancelled" as const
  if (result.isError) throw new Error("ChatGPT did not accept the request. Try again or use Add to current chat.")
  return "sent" as const
}
