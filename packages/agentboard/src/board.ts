import { legacyBoardRows } from "./legacy-board"
import path from "node:path"
import { dependenciesFromRawIssues, normalizeIssues, runBd } from "./beads"
import { COLUMN_TITLES, REVIEW_LABEL, Status } from "./types"
import type { AgentBoardBoard, BeadsIssue, Project, Position } from "./types"

export function projectBoard(project: Project, issues: BeadsIssue[], positions: Position[] = []): AgentBoardBoard {
  const dependencies = dependenciesFromRawIssues(issues)
  const issueMap = new Map(issues.map((issue) => [issue.id, issue]))
  const blocked = new Set(
    dependencies
      .filter((edge) => edge.type === "blocks" && issueMap.get(edge.toIssueID)?.status !== "closed")
      .map((edge) => edge.fromIssueID),
  )
  return {
    project,
    generatedAt: Date.now(),
    columns: Status.options.map((id) => ({
      id,
      title: COLUMN_TITLES[id],
      cards: issues
        .filter((issue) => columnForIssue(issue) === id)
        .map((issue) => ({
          issue: {
            id: issue.id,
            title: issue.title,
            status: issue.status,
            description: issue.description,
            priority: issue.priority,
            labels: issue.labels,
            blocked: issue.status !== "closed" && (issue.status === "blocked" || blocked.has(issue.id)),
            // Carry drawer metadata without duplicating descriptions and graph edges.
            // issue_context still returns the complete freshly read Beads issue.
            raw: Object.fromEntries(
              Object.entries(issue.raw).filter(([key]) =>
                [
                  "issue_type",
                  "notes",
                  "created_at",
                  "updated_at",
                  "closed_at",
                  "close_reason",
                  "acceptance_criteria",
                  "design",
                  "assignee",
                  "defer_until",
                  "owner",
                ].includes(key),
              ),
            ),
          },
          column: id,
        })),
    })),
    graph: { dependencies, positions },
  }
}

export function columnForIssue(issue: BeadsIssue) {
  if (issue.status === "closed") return "closed"
  if (issue.labels?.includes(REVIEW_LABEL) || issue.status === "needs_review") return "needs_review"
  if (issue.status === "in_progress") return "in_progress"
  return "open"
}

export async function loadBoard(project: Project, positions: Position[], signal?: AbortSignal) {
  // A multi-thousand-issue legacy list hydrates several tables. Reuse its projection
  // only when Dolt confirms the same live working set and the project config matches.
  const config = path.join(project.directory, ".beads")
  const revision = async () => {
    const rows = await runBd(
      project.directory,
      ["sql", "--readonly", "SELECT DOLT_HASHOF_DB('WORKING') AS revision"],
      signal,
    )
    const hash = Array.isArray(rows) && rows[0]?.revision
    if (typeof hash !== "string" || !hash.length) return
    return String(
      Bun.hash(
        JSON.stringify([
          hash,
          await Bun.file(path.join(config, "config.yaml"))
            .text()
            .catch(() => ""),
          await Bun.file(path.join(config, "metadata.json")).text(),
        ]),
      ),
    )
  }
  const large = cached?.directory === project.directory || Bun.file(path.join(config, "issues.jsonl")).size > 500000
  const version = large ? await revision().catch(() => undefined) : undefined
  signal?.throwIfAborted()
  if (version && cached?.directory === project.directory && cached.version === version)
    return {
      ...cached.board,
      revision: version,
      project,
      generatedAt: Date.now(),
      graph: { ...cached.board.graph, positions },
    }
  const bulk = large ? await legacyBoardRows(project.directory, signal).catch(() => undefined) : undefined
  signal?.throwIfAborted()
  const listed =
    bulk ?? normalizeIssues(await runBd(project.directory, ["list", "--all", "--limit", "0", "--tree=false"], signal))
  // Current Beads lists already include complete edges and notes. Older lists
  // with counts only need details for issues with unresolved edge data.
  const incomplete = listed.filter(
    (issue) =>
      !Array.isArray(issue.raw.dependencies) &&
      (issue.raw.dependency_count === undefined || Number(issue.raw.dependency_count) > 0),
  )
  const chunks = Array.from({ length: Math.ceil(incomplete.length / 200) }, (_, index) =>
    incomplete.slice(index * 200, (index + 1) * 200),
  )
  const issues = (
    await Promise.all(
      chunks.map(async (chunk) =>
        normalizeIssues(await runBd(project.directory, ["show", ...chunk.map((issue) => issue.id)], signal)),
      ),
    )
  ).flat()
  const details = new Map(issues.map((issue) => [issue.id, issue]))
  const board = projectBoard(
    project,
    listed.map((issue) => details.get(issue.id) ?? issue),
    positions,
  )
  if (version && version === (await revision().catch(() => undefined))) {
    cached = { directory: project.directory, version, board }
    return { ...board, revision: version }
  }
  return board
}

let cached: { directory: string; version: string; board: AgentBoardBoard } | undefined
