import { ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js"
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import type { OpenAIExtensions } from "@openai/mcp-extensions/server"
import { loadBoard } from "./board"
import { showIssue } from "./beads"
import { issuePrompt } from "./prompts"
import { issueResourceURI, readIssueLink } from "./issue-selection"
import type { Store } from "./store"

export function registerIssueMentions(server: McpServer, extensions: OpenAIExtensions, store: Store) {
  server.registerResource(
    "AgentBoard issue",
    new ResourceTemplate("agentboard://projects/{projectID}/issues/{issueID}", { list: undefined }),
    { mimeType: "application/json", description: "Current issue context from a connected local Beads project." },
    async (uri) => {
      const selection = readIssueLink(uri.href)
      if (!selection) throw new Error("Invalid AgentBoard issue link.")
      const project = store.get(selection.projectID)
      const issue = await showIssue(project.directory, selection.issueID)
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify({ project, issue, prompt: issuePrompt(project, issue, "discuss") }),
          },
        ],
      }
    },
  )
  extensions.mentions.setHandler(async ({ query }) => {
    const id = store.selected()
    if (!id) return { items: [] }
    if (query.length > 500) return { items: [] }
    const board = await loadBoard(store.get(id), store.positions(id))
    const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
    return {
      items: board.columns
        .flatMap((column) => column.cards)
        .filter(({ issue }) => words.every((word) => `${issue.id} ${issue.title}`.toLocaleLowerCase().includes(word)))
        .slice(0, 20)
        .map(({ issue }) => ({
          type: "resource_link" as const,
          uri: issueResourceURI({ projectID: id, issueID: issue.id }),
          name: issue.id,
          title: issue.title,
          description: `${board.project.name} · ${issue.id} · ${issue.status ?? "open"} · P${issue.priority ?? 2}`,
          mimeType: "application/json",
          _meta: {
            "openai/preview": {
              target: { type: "tool", name: "board_open", arguments: { projectID: id, issueID: issue.id } },
            },
          },
        })),
    }
  })
}
