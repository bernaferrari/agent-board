import { z } from "zod"

const eventID = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/)
const title = z.string().trim().min(1).max(200)
const chatURL = z
  .string()
  .max(4096)
  .refine((value) => !!chatLink(value), "Use an actual ChatGPT conversation or Codex thread URL.")
  .transform((value) => chatLink(value)!)
const artifactURL = z
  .string()
  .max(4096)
  .refine((value) => !!artifactLink(value), "Use an HTTPS artifact URL or an absolute local file path.")
  .transform((value) => artifactLink(value)!)

export const ActivityInput = z
  .object({
    eventID,
    kind: z.enum(["started", "progress", "blocked", "review", "completed", "failed"]),
    summary: z.string().trim().min(1).max(4000),
    chat: z.object({ title, url: chatURL }).strict().optional(),
    artifacts: z
      .array(z.object({ title, url: artifactURL }).strict())
      .max(20)
      .default([]),
  })
  .strict()
export type ActivityInput = z.infer<typeof ActivityInput>

export const IssueActivity = ActivityInput.extend({
  id: z.string().uuid(),
  recordedAt: z.string().datetime(),
  source: z.literal("agent-reported"),
})
export type IssueActivity = z.infer<typeof IssueActivity>

export const ActivityPage = z.object({
  events: z.array(IssueActivity).max(100),
  total: z.number().int().min(0),
  hasMore: z.boolean(),
})
export type ActivityPage = z.infer<typeof ActivityPage>

// Shared with the UI: validation never opens, reads or downloads the destination.
export function activityLink(input: string) {
  return chatLink(input) ?? artifactLink(input)
}

function chatLink(input: string) {
  if (/[\x00-\x1f\x7f]/.test(input)) return undefined
  const value = input.trim()
  if (/^codex:\/\/threads\/[a-zA-Z0-9][a-zA-Z0-9._-]{0,199}$/.test(value)) return value
  if (!URL.canParse(value)) return undefined
  const url = new URL(value)
  if (
    url.protocol !== "https:" ||
    url.hostname !== "chatgpt.com" ||
    url.port ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    return undefined
  if (!/^\/(?:g\/[a-zA-Z0-9_-]{1,200}\/)?c\/[a-zA-Z0-9][a-zA-Z0-9_-]{0,199}\/?$/.test(url.pathname)) return undefined
  return url.href
}

function artifactLink(input: string) {
  if (/[\x00-\x1f\x7f]/.test(input)) return undefined
  const value = input.trim()
  if (/^\/(?!\/)/.test(value) || /^[a-zA-Z]:[\\/](?![\\/])/.test(value)) return value
  if (!URL.canParse(value)) return undefined
  const url = new URL(value)
  if (url.protocol !== "https:" || !url.hostname || url.username || url.password) return undefined
  return url.href
}
