import { z } from "zod"

export const Status = z.enum(["open", "in_progress", "needs_review", "closed"])
export type AgentBoardColumnID = z.infer<typeof Status>
export const IssueType = z.enum(["task", "bug", "feature", "epic", "chore", "decision"])
export const Issue = z
  .object({
    id: z.string().min(1),
    title: z.string(),
    status: z.string().optional(),
    description: z.string().optional(),
    priority: z.union([z.number(), z.string()]).optional(),
    labels: z.array(z.string()).optional(),
    blocked: z.boolean().optional(),
  })
  .passthrough()
export type BeadsIssue = z.infer<typeof Issue> & {
  raw: Record<string, unknown>
}
export type AgentBoardDependency = {
  fromIssueID: string
  toIssueID: string
  type: string
}
export type AgentBoardCard = { issue: BeadsIssue; column: AgentBoardColumnID }
export const TrackerStatus = z.enum(["present", "missing", "unavailable", "unknown"])
export type TrackerStatus = z.infer<typeof TrackerStatus>
export type Project = { id: string; name: string; directory: string; tracker?: TrackerStatus }
export type ProjectSuggestion = { name: string; directory: string; tracker?: TrackerStatus }
export type Position = { issueID: string; x: number; y: number }
export const BoardLayout = z.object({
  columns: z.array(z.enum(["blocked", "open", "in_progress", "needs_review", "closed", "deferred", "other"])).max(7),
  cards: z.array(z.string().min(1).max(200)).max(50000),
})
export type BoardLayout = z.infer<typeof BoardLayout>
export type AgentBoardBoard = {
  revision?: string
  layout?: BoardLayout
  project: Project
  generatedAt: number
  columns: { id: AgentBoardColumnID; title: string; cards: AgentBoardCard[] }[]
  graph: { dependencies: AgentBoardDependency[]; positions: Position[] }
}
export type Snapshot = {
  writeCommitted?: boolean
  projects: Project[]
  suggestions: ProjectSuggestion[]
  board: AgentBoardBoard | null
  problem?: string
  projectProblem?: string
  createdIssueID?: string
  selectedIssueID?: string
  folderPickerAvailable?: boolean
}
export const COLUMN_TITLES = {
  open: "Open",
  in_progress: "In Progress",
  needs_review: "Needs Review",
  closed: "Closed",
}
export const REVIEW_LABEL = "agentboard:review"
