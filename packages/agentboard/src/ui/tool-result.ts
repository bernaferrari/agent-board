import { z } from "zod"
import { BoardLayout, Issue, Status, TrackerStatus } from "../types"

const project = z.object({ id: z.string(), name: z.string(), directory: z.string(), tracker: TrackerStatus.optional() })
const snapshot = z.object({
  projects: z.array(project),
  suggestions: z
    .array(z.object({ name: z.string(), directory: z.string(), tracker: TrackerStatus.optional() }))
    .default([]),
  board: z
    .object({
      project,
      revision: z.string().optional(),
      layout: BoardLayout.optional(),
      generatedAt: z.number(),
      columns: z.array(
        z.object({
          id: Status,
          title: z.string(),
          cards: z.array(z.object({ issue: Issue.extend({ raw: z.record(z.string(), z.unknown()) }), column: Status })),
        }),
      ),
      graph: z.object({
        dependencies: z.array(z.object({ fromIssueID: z.string(), toIssueID: z.string(), type: z.string() })),
        positions: z.array(z.object({ issueID: z.string(), x: z.number(), y: z.number() })),
      }),
    })
    .nullable(),
  writeCommitted: z.boolean().optional(),
  problem: z.string().optional(),
  projectProblem: z.string().optional(),
  createdIssueID: z.string().min(1).optional(),
  selectedIssueID: z.string().min(1).max(200).optional(),
  folderPickerAvailable: z.boolean().optional(),
})

export function readToolData(result: {
  content?: { type: string; text?: string }[]
  structuredContent?: unknown
  isError?: boolean
}) {
  const text = result.content
    ?.filter((item) => item.type === "text")
    .map((item) => item.text ?? "")
    .join("\n")
  if (result.isError) throw new Error(text || "The action failed. Try again.")
  if (result.structuredContent == null && !text)
    throw new Error("The desktop response did not include workspace data. Try loading again.")
  // Some host transports preserve JSON text but omit structuredContent.
  // Reject unreadable responses before workspace state can be replaced.
  const structured = result.structuredContent
  const data =
    structured && typeof structured === "object" && !Array.isArray(structured)
      ? structured
      : text
        ? parseText(text)
        : structured
  const parsed = z.record(z.string(), z.unknown()).safeParse(data)
  if (!parsed.success) throw new Error("The desktop returned unreadable workspace data. Try loading again.")
  return parsed.data
}

export function readSnapshot(data: Record<string, unknown>) {
  const parsed = snapshot.safeParse(data)
  if (!parsed.success) throw new Error("The desktop returned incomplete workspace data. Try loading again.")
  return parsed.data
}

function parseText(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    throw new Error("The desktop returned unreadable workspace data. Try loading again.")
  }
}
