import path from "node:path"
import { tmpdir } from "node:os"
import { z } from "zod"
import { Issue } from "./types"
import type { BeadsIssue, AgentBoardDependency } from "./types"

// Embedded trackers and legacy server trackers can coexist on the same desktop.
const versions = new Map<string, Promise<number>>()
async function binaryFor(directory: string) {
  const metadata = await Bun.file(path.join(directory, ".beads/metadata.json"))
    .json()
    .catch(() => undefined)
  // Match the original desktop's explicit CLI override for pre-migration server trackers.
  if (metadata?.dolt_mode === "server" && Bun.env.BD_BIN) {
    const override = Bun.which(Bun.env.BD_BIN)
    if (!override) throw new Error("BD_BIN does not point to an executable Beads CLI.")
    return override
  }
  const primary = Bun.which("bd")
  if (!primary) throw new Error("Beads (bd) is missing from the desktop PATH.")
  if (metadata?.dolt_mode !== "embedded") return primary
  const candidates = [
    ...new Set([
      primary,
      ...(Bun.env.PATH ?? "")
        .split(path.delimiter)
        .filter((dir) => path.isAbsolute(dir))
        .map((dir) => Bun.which("bd", { PATH: dir }))
        .filter((file): file is string => !!file),
    ]),
  ]
  for (const file of candidates) {
    if (!versions.has(file)) {
      const probe = Bun.spawn([file, "--version"], { cwd: tmpdir(), stdout: "pipe", stderr: "ignore", timeout: 15000 })
      versions.set(
        file,
        new Response(probe.stdout).text().then((output) => Number(/bd version v?(\d+)\./.exec(output)?.[1] ?? -1)),
      )
    }
    const major = await versions.get(file)!
    if (major < 0) versions.delete(file)
    if (major >= 1) return file
  }
  if (await Bun.file(path.join(directory, ".beads", "embeddeddolt.gate.lock")).exists())
    throw new Error(
      "This project uses embedded Beads storage. AgentBoard could not find a compatible bd on the desktop PATH. Check bd --version and reopen the board.",
    )
  return primary
}

export async function runBd(directory: string, args: string[], signal?: AbortSignal) {
  const binary = await binaryFor(directory)
  signal?.throwIfAborted()
  const process = Bun.spawn([binary, ...args, "--json"], {
    cwd: directory,
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
    timeout: args[0] === "list" ? 240000 : 30000,
    signal,
    env: Object.fromEntries(
      Object.entries(Bun.env).filter(
        ([key]) => !["BEADS_DIR", "BEADS_DB", "BEADS_DOLT_DATABASE", "BD_ROOT"].includes(key),
      ),
    ),
  })
  const [output, error, code] = await Promise.all([
    new Response(process.stdout).text(),
    new Response(process.stderr).text(),
    process.exited,
  ])
  if (code !== 0) {
    const detail = error.trim() || output.trim()
    const parsed = z.object({ error: z.string() }).safeParse(await new Response(detail).json().catch(() => null))
    const message = parsed.success ? parsed.data.error : detail
    throw new Error(
      message.split("\n\n")[0] || `Beads exited with code ${code}. Check the tracker with bd dolt status.`,
    )
  }
  if (!output.trim()) return null
  return JSON.parse(output) as unknown
}

export function normalizeIssue(input: unknown): BeadsIssue {
  const parsed = Issue.parse(input)
  return { ...parsed, raw: parsed }
}

export function normalizeIssues(input: unknown) {
  return z
    .array(z.unknown())
    .parse(input ?? [])
    .map(normalizeIssue)
}

export async function showIssue(directory: string, id: string) {
  const result = await runBd(directory, ["show", id])
  return normalizeIssue(Array.isArray(result) ? result[0] : result)
}

// Beads edges point from the dependent issue to its prerequisite.
export function dependenciesFromRawIssues(issues: BeadsIssue[]): AgentBoardDependency[] {
  const seen = new Set<string>()
  return issues
    .flatMap((issue) => {
      const dependencies = z.array(z.unknown()).safeParse(issue.raw.dependencies)
      const blocked = z.array(z.string()).safeParse(issue.raw.blocked_by)
      const parent = ["parent", "parent_id", "parent_issue", "parent_issue_id", "epic", "epic_id"]
        .map((key) => issueReference(issue.raw[key]))
        .find((id) => !!id)
      const parents = parent ? [{ fromIssueID: issue.id, toIssueID: parent, type: "parent-child" }] : []
      const children = ["children", "child_ids", "child_issue_ids", "subtasks", "subtask_ids"].flatMap((key) => {
        const value = issue.raw[key]
        return Array.isArray(value)
          ? value.flatMap((item: unknown) => {
              const child = issueReference(item)
              return child ? [{ fromIssueID: child, toIssueID: issue.id, type: "parent-child" }] : []
            })
          : []
      })
      return [
        ...(dependencies.success
          ? dependencies.data.flatMap((item) => {
              if (typeof item === "string") return [{ fromIssueID: issue.id, toIssueID: item, type: "blocks" }]
              const edge = z
                .object({
                  id: z.string().optional(),
                  depends_on_id: z.string().optional(),
                  dependency_id: z.string().optional(),
                  type: z.string().optional(),
                  dependency_type: z.string().optional(),
                })
                .safeParse(item)
              if (!edge.success) return []
              const target = edge.data.depends_on_id ?? edge.data.dependency_id ?? edge.data.id
              return target
                ? [
                    {
                      fromIssueID: issue.id,
                      toIssueID: target,
                      type: edge.data.type ?? edge.data.dependency_type ?? "blocks",
                    },
                  ]
                : []
            })
          : []),
        ...(blocked.success
          ? blocked.data.map((id) => ({
              fromIssueID: issue.id,
              toIssueID: id,
              type: "blocks",
            }))
          : []),
        ...parents,
        ...children,
      ]
    })
    .filter((edge) => {
      const key = `${edge.fromIssueID}:${edge.toIssueID}:${edge.type}`
      if (edge.fromIssueID === edge.toIssueID || seen.has(key)) return false
      seen.add(key)
      return true
    })
}

function issueReference(value: unknown): string | undefined {
  if (typeof value === "string") return value.trim() || undefined
  if (value && typeof value === "object" && "id" in value && typeof value.id === "string")
    return value.id.trim() || undefined
  return undefined
}
