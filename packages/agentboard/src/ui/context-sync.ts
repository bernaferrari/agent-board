import { readIssueSelection } from "../issue-selection"
import type { App } from "@modelcontextprotocol/ext-apps"

export function contextForHost(
  params: Parameters<App["updateModelContext"]>[0],
  capabilities: NonNullable<ReturnType<App["getHostCapabilities"]>>["updateModelContext"],
) {
  if (!capabilities?.text && !capabilities?.structuredContent) return
  return {
    ...(capabilities.text ? { content: params.content } : {}),
    ...(capabilities.structuredContent ? { structuredContent: params.structuredContent } : {}),
  }
}

// Hosts echo model-context updates. Own acknowledgements must not navigate back
// to an earlier card if the user selected another while the update was in flight.
export function createContextTracker() {
  const ownUpdates = new Set<string>()
  const pending = new Map<string, number>()
  return {
    isOwn(context: { updateId: string; structuredContent?: Record<string, unknown> }) {
      const key = JSON.stringify(readIssueSelection(context.structuredContent))
      return ownUpdates.has(context.updateId) || (!!key && pending.has(key))
    },
    async update(
      content: Record<string, unknown> | undefined,
      deliver: () => Promise<{ updateId?: string } | undefined>,
    ) {
      const key = JSON.stringify(readIssueSelection(content))
      if (key) pending.set(key, (pending.get(key) ?? 0) + 1)
      return deliver()
        .then((result) => {
          if (result?.updateId) ownUpdates.add(result.updateId)
          if (ownUpdates.size > 100) ownUpdates.delete(ownUpdates.values().next().value!)
          return result
        })
        .finally(() => {
          if (!key) return
          if ((pending.get(key) ?? 0) > 1) {
            pending.set(key, pending.get(key)! - 1)
            return
          }
          pending.delete(key)
        })
    },
  }
}
