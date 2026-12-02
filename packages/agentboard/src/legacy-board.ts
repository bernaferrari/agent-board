import path from "node:path"
import { normalizeIssue, runBd } from "./beads"

// 0.62 server trackers fetch labels, edges and counts separately for every listed ID.
// This read-only projection handles ordinary issues in one statement. Let the CLI
// apply its own visibility rules on workspaces with templates, wisps or custom types.
export async function legacyBoardRows(directory: string, signal?: AbortSignal) {
  const root = path.join(directory, ".beads")
  const metadata = await Bun.file(path.join(root, "metadata.json")).json()
  if (metadata.dolt_mode !== "server") return
  const config = await Bun.file(path.join(root, "config.yaml")).text()
  if (/^[^#\n]*\b(?:types|infra)\b/m.test(config)) return
  const rows = await runBd(
    directory,
    [
      "sql",
      "--readonly",
      `
    SELECT i.id, i.title, i.description, i.status, i.priority, i.issue_type,
           i.notes, i.acceptance_criteria, i.design, i.created_at, i.updated_at,
           i.closed_at, i.close_reason, i.assignee, i.owner, i.defer_until,
           l.labels, d.dependencies,
           (i.ephemeral OR i.is_template OR i.issue_type NOT IN ('task','bug','feature','chore','epic','decision')
             OR EXISTS (SELECT 1 FROM wisps LIMIT 1)
             OR EXISTS (SELECT 1 FROM config WHERE \`key\`='types.infra' AND value <> '')) AS needs_cli
      FROM issues i
      LEFT JOIN (SELECT issue_id, JSON_ARRAYAGG(label) labels FROM labels GROUP BY issue_id) l ON l.issue_id=i.id
      LEFT JOIN (SELECT issue_id, JSON_ARRAYAGG(JSON_OBJECT('depends_on_id',depends_on_id,'type',type)) dependencies
                   FROM dependencies GROUP BY issue_id) d ON d.issue_id=i.id
      ORDER BY i.priority, i.created_at DESC, i.id
  `,
    ],
    signal,
  )
  if (!Array.isArray(rows) || !rows.length || rows.some((row) => Number(row.needs_cli) !== 0)) return
  return rows.map((row) =>
    normalizeIssue({
      ...Object.fromEntries(
        Object.entries(row).filter(([key, value]) => key !== "needs_cli" && value !== null && value !== ""),
      ),
      labels: typeof row.labels === "string" ? JSON.parse(row.labels) : (row.labels ?? []),
      dependencies: typeof row.dependencies === "string" ? JSON.parse(row.dependencies) : (row.dependencies ?? []),
    }),
  )
}
