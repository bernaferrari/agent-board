import { z } from "zod"

export const IssueSelection = z.object({
  projectID: z.string().uuid(),
  issueID: z
    .string()
    .min(1)
    .max(200)
    .regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/)
    .optional(),
})
export type IssueSelection = z.infer<typeof IssueSelection>

export function issueResourceURI(selection: IssueSelection & { issueID: string }) {
  return `agentboard://projects/${selection.projectID}/issues/${selection.issueID}`
}

export function readIssueSelection(content: unknown) {
  const parsed = z.object({ agentboard: IssueSelection }).safeParse(content)
  return parsed.success ? parsed.data.agentboard : undefined
}

export function readIssueLink(value: string) {
  if (!URL.canParse(value)) return
  const url = new URL(value)
  if (url.protocol !== "agentboard:" || url.hostname !== "projects" || url.search || url.hash) return
  const match = /^\/([^/]+)\/issues\/([^/]+)$/.exec(url.pathname)
  if (!match) return
  const parsed = IssueSelection.required().safeParse({ projectID: match[1], issueID: match[2] })
  return parsed.success ? parsed.data : undefined
}
