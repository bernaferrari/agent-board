import { Database } from "bun:sqlite"
import { mkdir, realpath, stat } from "node:fs/promises"
import path from "node:path"
import { z } from "zod"
import { BoardLayout } from "./types"
import type { Position, Project } from "./types"
import { ActivityInput, ActivityPage, IssueActivity } from "./activity"

export async function createStore(directory: string) {
  await mkdir(directory, { recursive: true })
  const db = new Database(path.join(directory, "agentboard.sqlite"), {
    create: true,
  })
  db.exec(`PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS project (id TEXT PRIMARY KEY, name TEXT NOT NULL, directory TEXT NOT NULL UNIQUE);
    CREATE TABLE IF NOT EXISTS suggestion (directory TEXT PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS preference (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS position (project_id TEXT NOT NULL, issue_id TEXT NOT NULL, x REAL NOT NULL, y REAL NOT NULL, PRIMARY KEY (project_id, issue_id));
    CREATE TABLE IF NOT EXISTS issue_activity (sequence INTEGER PRIMARY KEY AUTOINCREMENT, project_id TEXT NOT NULL, issue_id TEXT NOT NULL, event_id TEXT NOT NULL, input TEXT NOT NULL, event TEXT NOT NULL, UNIQUE(project_id, issue_id, event_id));
    CREATE INDEX IF NOT EXISTS issue_activity_lookup ON issue_activity(project_id, issue_id, sequence);`)
  return {
    selected: () =>
      z.object({ value: z.string() }).safeParse(db.query("SELECT value FROM preference WHERE key = 'project'").get())
        .data?.value,
    select(id: string) {
      db.query("INSERT OR REPLACE INTO preference (key, value) VALUES ('project', ?)").run(id)
    },
    suggestions: () =>
      z
        .array(z.object({ name: z.string(), directory: z.string() }))
        .parse(db.query("SELECT name, directory FROM suggestion ORDER BY name").all()),
    importProjects(directories: string[]) {
      if (directories.some((directory) => !path.isAbsolute(directory)))
        throw new Error("Desktop project choices must use absolute local folder paths.")
      db.transaction(() => {
        db.exec("DELETE FROM suggestion")
        directories.forEach((directory) =>
          db
            .query("INSERT OR REPLACE INTO suggestion (directory, name) VALUES (?, ?)")
            .run(directory, path.basename(directory)),
        )
      })()
    },
    list: () =>
      z
        .array(z.object({ id: z.string(), name: z.string(), directory: z.string() }))
        .parse(db.query("SELECT * FROM project ORDER BY name").all()),
    get(id: string): Project {
      const project = z
        .object({ id: z.string(), name: z.string(), directory: z.string() })
        .safeParse(db.query("SELECT * FROM project WHERE id = ?").get(id))
      if (!project.success) throw new Error("Project is not connected. Connect its folder first.")
      return project.data
    },
    async connect(directory: string) {
      if (!path.isAbsolute(directory)) throw new Error("Choose an absolute project folder path.")
      const resolved = await realpath(directory).catch(() => undefined)
      if (!resolved) throw new Error("This project folder is unavailable. Check the path and local filesystem access.")
      if (!(await stat(path.join(resolved, ".beads")).catch(() => undefined))?.isDirectory())
        throw new Error("This folder needs a Beads tracker. Run bd init there first.")
      const existing = db.query("SELECT id FROM project WHERE directory = ?").get(resolved)
      const id = z.object({ id: z.string() }).safeParse(existing)
      const project = {
        id: id.success ? id.data.id : crypto.randomUUID(),
        name: path.basename(resolved),
        directory: resolved,
      }
      db.query(
        "INSERT INTO project (id, name, directory) VALUES (?, ?, ?) ON CONFLICT(directory) DO UPDATE SET name = excluded.name",
      ).run(project.id, project.name, project.directory)
      return project
    },
    layout(projectID: string) {
      const row = z
        .object({ value: z.string() })
        .safeParse(db.query("SELECT value FROM preference WHERE key = ?").get(`board:${projectID}`))
      return row.success ? BoardLayout.parse(JSON.parse(row.data.value)) : { columns: [], cards: [] }
    },
    saveLayout(projectID: string, layout: BoardLayout) {
      db.query("INSERT OR REPLACE INTO preference (key, value) VALUES (?, ?)").run(
        `board:${projectID}`,
        JSON.stringify(layout),
      )
    },
    positions(projectID: string) {
      return z
        .array(z.object({ issueID: z.string(), x: z.number(), y: z.number() }))
        .parse(db.query("SELECT issue_id AS issueID, x, y FROM position WHERE project_id = ?").all(projectID))
    },
    savePositions(projectID: string, positions: Position[]) {
      db.transaction(() =>
        positions.forEach((item) =>
          db
            .query("INSERT OR REPLACE INTO position (project_id, issue_id, x, y) VALUES (?, ?, ?, ?)")
            .run(projectID, item.issueID, item.x, item.y),
        ),
      )()
    },
    removeIssue(projectID: string, issueID: string) {
      db.transaction(() => {
        db.query("DELETE FROM position WHERE project_id = ? AND issue_id = ?").run(projectID, issueID)
        db.query("DELETE FROM issue_activity WHERE project_id = ? AND issue_id = ?").run(projectID, issueID)
        const row = z
          .object({ value: z.string() })
          .safeParse(db.query("SELECT value FROM preference WHERE key = ?").get(`board:${projectID}`))
        if (!row.success) return
        const layout = BoardLayout.parse(JSON.parse(row.data.value))
        db.query("UPDATE preference SET value = ? WHERE key = ?").run(
          JSON.stringify({ ...layout, cards: layout.cards.filter((id) => id !== issueID) }),
          `board:${projectID}`,
        )
      })()
    },
    activity(projectID: string, issueID: string) {
      const rows = z
        .array(z.object({ event: z.string() }))
        .parse(
          db
            .query(
              "SELECT event FROM issue_activity WHERE project_id = ? AND issue_id = ? ORDER BY sequence DESC LIMIT 100",
            )
            .all(projectID, issueID),
        )
      const total = z
        .object({ total: z.number().int() })
        .parse(
          db
            .query("SELECT COUNT(*) AS total FROM issue_activity WHERE project_id = ? AND issue_id = ?")
            .get(projectID, issueID),
        ).total
      return ActivityPage.parse({
        events: rows.map((row) => JSON.parse(row.event)),
        total,
        hasMore: total > rows.length,
      })
    },
    recordActivity(projectID: string, issueID: string, input: ActivityInput) {
      const parsed = ActivityInput.parse(input)
      const encoded = JSON.stringify(parsed)
      return db.transaction(() => {
        const existing = z
          .object({ input: z.string(), event: z.string() })
          .safeParse(
            db
              .query("SELECT input, event FROM issue_activity WHERE project_id = ? AND issue_id = ? AND event_id = ?")
              .get(projectID, issueID, parsed.eventID),
          )
        if (existing.success) {
          if (existing.data.input !== encoded)
            throw new Error(
              "This activity event ID already has a different report. Use a new eventID for new activity.",
            )
          return IssueActivity.parse(JSON.parse(existing.data.event))
        }
        const event = IssueActivity.parse({
          ...parsed,
          id: crypto.randomUUID(),
          recordedAt: new Date().toISOString(),
          source: "agent-reported",
        })
        db.query(
          "INSERT INTO issue_activity (project_id, issue_id, event_id, input, event) VALUES (?, ?, ?, ?, ?)",
        ).run(projectID, issueID, parsed.eventID, encoded, JSON.stringify(event))
        return event
      })()
    },
    close: () => db.close(),
  }
}
export type Store = Awaited<ReturnType<typeof createStore>>
