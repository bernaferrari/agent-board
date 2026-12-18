import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server"
import { OpenAIExtensions } from "@openai/mcp-extensions/server"
import { z } from "zod"
import { homedir } from "node:os"
import path from "node:path"
import { boardTransfers } from "./board-transfer"
import { loadBoard } from "./board"
import { runBd, showIssue } from "./beads"
import { issuePrompt } from "./prompts"
import { createStore } from "./store"
import { readDesktopProjects } from "./desktop-projects"
import { inspectTracker } from "./project-status"
import { chooseProjectFolder } from "./folder-picker"
import { registerIssueMentions } from "./mentions"
import type { Store } from "./store"
import { BoardLayout, IssueType, REVIEW_LABEL, Status } from "./types"
import { ActivityInput } from "./activity"

const URI = "ui://agent-board/workspace"
const identity = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/)
const projectID = z.string().uuid()
const issueLabel = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .refine(
    (value) => !/[,\0\r\n]/.test(value) && value !== REVIEW_LABEL,
    "Use a label without commas or line breaks; the review label is managed by issue status.",
  )
const readOnly = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
}
const write = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: false,
}

export function createServer(
  store: Store,
  html: string,
  options: { workspace?: string; desktopState?: string; chooseFolder?: () => Promise<string | null> } = {},
) {
  const server = new McpServer({ name: "agent-board", version: "0.1.38" })
  const extensions = new OpenAIExtensions(server)
  registerIssueMentions(server, extensions, store)
  const projectChoices = async () => {
    const desktop = options.workspace
      ? {
          suggestions: [{ directory: options.workspace, name: path.basename(options.workspace) || options.workspace }],
          projectProblem: undefined,
        }
      : await readDesktopProjects(options.desktopState)
    const projects = store.list()
    const desktopPaths = new Set(desktop.suggestions.map((item) => item.directory))
    const suggestions = [
      ...desktop.suggestions,
      ...store.suggestions().filter((item) => !desktopPaths.has(item.directory)),
    ]
    const statuses = new Map(
      await Promise.all(
        [...new Set([...projects, ...suggestions].map((item) => item.directory))].map(
          async (directory) => [directory, await inspectTracker(directory)] as const,
        ),
      ),
    )
    return {
      folderPickerAvailable: process.platform === "darwin" || !!options.chooseFolder,
      projects: projects.map((item) => ({ ...item, tracker: statuses.get(item.directory) })),
      suggestions: suggestions.map((item) => ({ ...item, tracker: statuses.get(item.directory) })),
      ...(desktop.projectProblem ? { projectProblem: desktop.projectProblem } : {}),
    }
  }
  const transfers = boardTransfers()
  let latestRead = 0
  const snapshot = async (id?: string, recover = false, signal?: AbortSignal) => {
    const read = ++latestRead
    const projects = store.list()
    const selected = id ?? store.selected() ?? projects[0]?.id
    const project = selected ? store.get(selected) : undefined
    const result = project
      ? await loadBoard(project, store.positions(project.id), signal)
          .then((board) => {
            const layout = store.layout(project.id)
            return {
              board: {
                ...board,
                layout,
                ...(board.revision
                  ? { revision: String(Bun.hash(JSON.stringify([board.revision, layout, board.graph.positions]))) }
                  : {}),
              },
            }
          })
          .catch((cause: unknown) => {
            if (!recover) throw cause
            return { board: null, problem: cause instanceof Error ? cause.message : String(cause) }
          })
      : { board: null }
    signal?.throwIfAborted()
    if (result.board && read === latestRead) store.select(result.board.project.id)
    return {
      ...(await projectChoices()),
      ...result,
    }
  }

  const pendingUpdates = new Map<string, Promise<void>>()
  const afterWrite = async (id: string, message: string, receiptOnly?: boolean) =>
    receiptOnly
      ? { writeCommitted: true }
      : snapshot(id).catch((cause: unknown) => ({
          projects: [],
          suggestions: [],
          board: null,
          writeCommitted: true,
          problem: `${message} Board refresh failed. ${cause instanceof Error ? cause.message : String(cause)}`,
        }))

  registerAppResource(server, "AgentBoard", URI, {}, async () => ({
    contents: [
      {
        uri: URI,
        mimeType: RESOURCE_MIME_TYPE,
        text: html,
        _meta: {
          ui: { csp: { connectDomains: [], resourceDomains: [] } },
          "openai/ui": {
            preferredDisplayMode: "fullscreen",
            availableDisplayModes: ["fullscreen"],
          },
        },
      },
    ],
  }))

  registerAppTool(
    server,
    "board_open",
    {
      title: "AgentBoard Workspace",
      description:
        "Open the local Beads board in the desktop workspace. Shows Board, List and Graph views. Call with no arguments to open the workspace, or a projectID and optional issueID to open a connected project and its issue sheet.",
      inputSchema: { projectID: projectID.optional(), issueID: identity.optional() },
      annotations: readOnly,
      _meta: {
        ui: { resourceUri: URI },
        "openai/ui": { entrypoints: [{ type: "global" }, { type: "thread" }] },
      },
    },
    // Opening navigation must never wait for a remembered tracker's database.
    async (input) => {
      if (input.issueID && !input.projectID) throw new Error("Supply projectID when opening a specific issue.")
      if (input.projectID && input.issueID) await showIssue(store.get(input.projectID).directory, input.issueID)
      if (!input.projectID) return response({ ...(await projectChoices()), board: null })
      const result = await transfers.start(async (signal) => ({
        ...(await snapshot(input.projectID, true, signal)),
        ...(input.issueID ? { selectedIssueID: input.issueID } : {}),
      }))
      // The host entrypoint only needs a reference. Encoded pages are widget-only.
      return response(
        "transferID" in result
          ? {
              transferID: result.transferID,
              waiting: true,
              ...(input.issueID ? { selectedIssueID: input.issueID } : {}),
            }
          : result,
      )
    },
  )

  server.registerTool(
    "project_import",
    {
      title: "Import desktop project choices",
      description:
        "Save local project choices returned by the desktop host's list_projects tool. Include only projects on this local host with absolute folder paths; exclude cloud ChatGPT projects and remote hosts. Does not connect, scan, or initialize their trackers. The user chooses a folder in AgentBoard before connecting.",
      inputSchema: { paths: z.array(z.string().trim().min(1).max(4096)).max(200) },
      annotations: write,
    },
    async (input) => {
      store.importProjects(input.paths)
      return response(await projectChoices())
    },
  )

  registerAppTool(
    server,
    "board_transfer",
    {
      title: "Read a board load",
      description: "Read a page of an in-progress board load or release it.",
      inputSchema: {
        transferID: z.string().uuid(),
        page: z.number().int().nonnegative().default(0),
        release: z.boolean().optional(),
      },
      _meta: { ui: { visibility: ["app"] } },
      annotations: readOnly,
    },
    async (input) => {
      if (input.release) {
        transfers.drop(input.transferID)
        return response({ released: true })
      }
      return response(await transfers.page(input.transferID, input.page))
    },
  )

  server.registerTool(
    "board_read",
    {
      title: "Read the project board",
      description: "Reload the connected project's board without opening another view.",
      inputSchema: {
        projectID: projectID.optional(),
        paged: z.boolean().optional(),
        knownRevision: z.string().optional(),
      },
      annotations: readOnly,
    },
    async (input) =>
      response(
        input.paged
          ? await transfers.start(async (signal) => {
              const value = await snapshot(input.projectID, !input.projectID, signal)
              return input.knownRevision && value.board?.revision === input.knownRevision
                ? { unchanged: true, generatedAt: value.board.generatedAt }
                : value
            })
          : await snapshot(input.projectID, !input.projectID),
      ),
  )

  server.registerTool(
    "project_list",
    {
      title: "List desktop project paths",
      description:
        "List saved local desktop project paths and connected AgentBoard folders. Reads desktop preferences without scanning folders or initializing trackers. Excludes remote and cloud projects.",
      inputSchema: {},
      annotations: readOnly,
    },
    async () => response(await projectChoices()),
  )

  server.registerTool(
    "project_inspect",
    {
      title: "Check a local project folder",
      description:
        "Check the explicitly chosen absolute folder path for an existing issue tracker without connecting or initializing it.",
      inputSchema: { directory: z.string().min(1).max(4096) },
      annotations: readOnly,
    },
    async (input) => {
      if (!path.isAbsolute(input.directory))
        throw new Error("Enter an absolute folder path, such as /Users/you/project.")
      return response({
        directory: input.directory,
        name: path.basename(input.directory),
        tracker: await inspectTracker(input.directory),
      })
    },
  )

  registerAppTool(
    server,
    "project_choose_folder",
    {
      title: "Choose a project folder",
      description:
        "Open the native local directory chooser after the user clicks Open folder. Cancellation returns no directory. Does not connect, import or initialize an issue tracker.",
      inputSchema: {},
      annotations: { ...readOnly, idempotentHint: false },
      _meta: { ui: { visibility: ["app"] } },
    },
    async () => response({ directory: await (options.chooseFolder ?? chooseProjectFolder)() }),
  )

  server.registerTool(
    "project_connect",
    {
      title: "Connect a local project",
      description:
        "Connect an absolute local folder selected by the user. The folder must already have a .beads tracker. Persists the connection for the desktop plugin.",
      inputSchema: { directory: z.string().min(1).max(4096), paged: z.boolean().optional() },
      annotations: write,
    },
    async (input) => {
      const project = await store.connect(input.directory)
      return response(
        input.paged
          ? await transfers.start((signal) => snapshot(project.id, false, signal))
          : await snapshot(project.id),
      )
    },
  )

  server.registerTool(
    "issue_context",
    {
      title: "Read issue context",
      description:
        "Reload a Beads issue, its dependencies and a local chat handoff prompt. Reading context does not start an agent or change the issue.",
      inputSchema: { projectID, issueID: identity, intent: z.enum(["work", "discuss"]).default("work") },
      annotations: readOnly,
    },
    async (input) => {
      const project = store.get(input.projectID)
      const issue = await showIssue(project.directory, input.issueID)
      return response({ project, issue, prompt: issuePrompt(project, issue, input.intent) })
    },
  )

  server.registerTool(
    "issue_activity_read",
    {
      title: "Read reported issue activity",
      description:
        "Read the latest 100 explicit agent-reported activity records for an existing Beads issue. These are reports, not host runtime telemetry or conversation history. Returns total and hasMore without deleting older records.",
      inputSchema: { projectID, issueID: identity },
      annotations: readOnly,
    },
    async (input) => {
      const project = store.get(input.projectID)
      await showIssue(project.directory, input.issueID)
      return response(store.activity(project.id, input.issueID))
    },
  )

  server.registerTool(
    "issue_activity_record",
    {
      title: "Report issue activity",
      description:
        "Append an explicit agent-reported started, progress, blocked, review, completed or failed event for an existing issue. Use a stable eventID to retry the same report; a changed report needs a new ID. Include only actual known chat/artifact links, never infer a conversation ID from the MCP session. Does not change Beads status, labels or notes. The server sets the timestamp.",
      inputSchema: { projectID, issueID: identity, ...ActivityInput.shape },
      annotations: { ...write, idempotentHint: true },
      _meta: { ui: { visibility: ["model"] } },
    },
    async (input) => {
      const project = store.get(input.projectID)
      await showIssue(project.directory, input.issueID)
      return response({
        event: store.recordActivity(project.id, input.issueID, {
          eventID: input.eventID,
          kind: input.kind,
          summary: input.summary,
          chat: input.chat,
          artifacts: input.artifacts,
        }),
      })
    },
  )

  server.registerTool(
    "issue_create",
    {
      title: "Create a project issue",
      description:
        "Create a task in a connected project with an actionable title, description and priority. Returns a refreshed board.",
      inputSchema: {
        projectID,
        receiptOnly: z.boolean().optional().describe("Return a write receipt without reloading the board."),
        title: z.string().trim().min(1).max(500),
        description: z.string().max(50000).optional(),
        priority: z.number().int().min(0).max(4).default(2),
        type: IssueType.default("task"),
        labels: z.array(issueLabel).max(100).optional(),
      },
      annotations: write,
    },
    async (input) => {
      const created = await runBd(store.get(input.projectID).directory, [
        "create",
        "--title",
        input.title,
        "--description",
        input.description ?? "",
        "--priority",
        String(input.priority),
        "--type",
        input.type,
        ...(input.labels?.length ? ["--labels", [...new Set(input.labels)].join(",")] : []),
      ])
      return response({
        ...(await afterWrite(input.projectID, "Issue created.", input.receiptOnly)),
        createdIssueID: z.object({ id: identity }).parse(Array.isArray(created) ? created[0] : created).id,
      })
    },
  )

  server.registerTool(
    "issue_update",
    {
      title: "Update a project issue",
      description:
        "Move an issue through Open, In Progress, Needs Review and Closed. An explicit status change clears scheduled deferral. Needs Review uses the agentboard:review label. Starting blocked work is rejected. Optionally append notes, edit title, description or priority; edits preserve existing status and deferral.",
      inputSchema: {
        projectID,
        issueID: identity,
        status: Status.optional(),
        title: z.string().trim().min(1).max(500).optional(),
        description: z.string().max(50000).optional(),
        priority: z.number().int().min(0).max(4).optional(),
        notes: z.string().max(50000).optional(),
        type: IssueType.optional(),
        receiptOnly: z.boolean().optional().describe("Return a write receipt without reloading the board."),
        expected: z
          .object({ title: z.string(), description: z.string(), priority: z.number(), type: z.string() })
          .optional(),
        addLabels: z.array(issueLabel).max(100).optional(),
        removeLabels: z.array(issueLabel).max(100).optional(),
      },
      annotations: write,
    },
    async (input) => {
      const project = store.get(input.projectID)
      const key = `${project.id}:${input.issueID}`
      // Keep the conflict check and write together across overlapping MCP requests.
      const update = (pendingUpdates.get(key) ?? Promise.resolve()).then(async () => {
        if (input.status === "in_progress") {
          const board = await loadBoard(project, store.positions(project.id))
          const card = board.columns.flatMap((column) => column.cards).find((card) => card.issue.id === input.issueID)
          if (!card) throw new Error("Issue no longer exists. Refresh the board.")
          if (card.issue.blocked) throw new Error("Resolve this issue's blockers before starting work.")
        }
        if (input.expected) {
          const issue = await showIssue(project.directory, input.issueID)
          const current = {
            title: issue.title,
            description: issue.description ?? "",
            priority: Number(issue.priority ?? 2),
            type: String(issue.raw.issue_type ?? "task"),
          }
          for (const field of ["title", "description", "priority", "type"] as const)
            if (
              input[field] !== undefined &&
              current[field] !== input.expected[field] &&
              current[field] !== input[field]
            )
              throw new Error(
                `The ${field} changed since you opened this draft. Copy your edits, discard the draft, and refresh before editing again.`,
              )
        }
        const args = ["update", input.issueID]
        if (input.status)
          args.push(
            "--status",
            input.status === "needs_review" ? "in_progress" : input.status,
            input.status === "needs_review" ? "--add-label" : "--remove-label",
            REVIEW_LABEL,
            "--defer",
            "",
          )
        if (input.title !== undefined) args.push("--title", input.title)
        if (input.description !== undefined) args.push("--description", input.description)
        if (input.priority !== undefined) args.push("--priority", String(input.priority))
        if (input.notes !== undefined) args.push("--append-notes", input.notes)
        if (input.type !== undefined) args.push("--type", input.type)
        if (input.addLabels?.length)
          args.push(...[...new Set(input.addLabels)].flatMap((label) => ["--add-label", label]))
        if (input.removeLabels?.length)
          args.push(...[...new Set(input.removeLabels)].flatMap((label) => ["--remove-label", label]))
        if (args.length === 2) throw new Error("Choose at least one field to update.")
        await runBd(project.directory, args)
      })
      const settled = update.catch(() => {})
      pendingUpdates.set(key, settled)
      await update.finally(() => {
        if (pendingUpdates.get(key) === settled) pendingUpdates.delete(key)
      })
      return response(await afterWrite(project.id, "Issue updated.", input.receiptOnly))
    },
  )

  registerAppTool(
    server,
    "issue_delete",
    {
      title: "Delete a project issue",
      description:
        "Permanently delete one issue after the user confirms in the app. Removes its dependency links and local presentation/activity records; never cascades to other issues. Returns a refreshed board.",
      inputSchema: { projectID, issueID: identity, confirmed: z.literal(true), paged: z.boolean().optional() },
      annotations: { ...write, destructiveHint: true },
      _meta: { ui: { visibility: ["app"] } },
    },
    async (input) => {
      const project = store.get(input.projectID)
      await showIssue(project.directory, input.issueID)
      await runBd(project.directory, ["delete", input.issueID, "--force"])
      store.removeIssue(project.id, input.issueID)
      return response(
        input.paged
          ? await transfers.start((signal) => snapshot(project.id, true, signal))
          : await snapshot(project.id, true),
      )
    },
  )

  server.registerTool(
    "dependency_update",
    {
      title: "Update an issue dependency",
      description:
        "Add or remove a blocking dependency. issueID depends on dependsOnID. Beads validates cycles. Returns the updated board and graph.",
      inputSchema: {
        projectID,
        issueID: identity,
        paged: z.boolean().optional(),
        dependsOnID: identity,
        action: z.enum(["add", "remove"]),
      },
      annotations: write,
    },
    async (input) => {
      await runBd(store.get(input.projectID).directory, ["dep", input.action, input.issueID, input.dependsOnID])
      return response(
        input.paged
          ? await transfers.start((signal) => snapshot(input.projectID, false, signal))
          : await snapshot(input.projectID),
      )
    },
  )

  server.registerTool(
    "board_save_layout",
    {
      title: "Save board order",
      description:
        "Save visual card and lane order for a connected project. Does not modify Beads issues or priorities.",
      inputSchema: { projectID, layout: BoardLayout },
      annotations: { ...write, idempotentHint: true },
    },
    async (input) => {
      store.get(input.projectID)
      store.saveLayout(input.projectID, {
        columns: [...new Set(input.layout.columns)],
        cards: [...new Set(input.layout.cards)],
      })
      return response({ layout: store.layout(input.projectID) })
    },
  )

  server.registerTool(
    "graph_save_positions",
    {
      title: "Save graph layout",
      description: "Save graph node coordinates for a connected project. Does not modify Beads issues.",
      inputSchema: {
        projectID,
        positions: z
          .array(
            z.object({
              issueID: identity,
              // A single chain of 5,000 issues spans almost 1.84 million layout pixels.
              x: z.number().finite().min(0).max(2_000_000),
              y: z.number().finite().min(0).max(2_000_000),
            }),
          )
          .max(5000),
      },
      annotations: { ...write, idempotentHint: true },
    },
    async (input) => {
      store.get(input.projectID)
      store.savePositions(input.projectID, input.positions)
      return response({ saved: true })
    },
  )

  return server
}

function response(data: Record<string, unknown>) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data) }],
    structuredContent: data,
  }
}

if (import.meta.main) {
  const workspace = process.argv.includes("--opencode") ? process.cwd() : undefined
  const store = await createStore(
    workspace
      ? (Bun.env.AGENTBOARD_DATA_DIR ?? path.join(homedir(), ".agentboard", "opencode"))
      : (Bun.env.PLUGIN_DATA ?? Bun.env.AGENTBOARD_DATA_DIR ?? path.join(homedir(), ".agentboard")),
  )
  if (Bun.env.AGENTBOARD_PROJECT_DIRECTORY) await store.connect(Bun.env.AGENTBOARD_PROJECT_DIRECTORY)
  const server = createServer(store, await Bun.file(new URL("./board.html", import.meta.url)).text(), { workspace })
  await server.connect(new StdioServerTransport())
}
