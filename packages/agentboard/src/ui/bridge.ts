import { App, applyDocumentTheme, applyHostFonts, applyHostStyleVariables } from "@modelcontextprotocol/ext-apps"
import { OpenAIExtensions } from "@openai/mcp-extensions/app"
import type { Snapshot } from "../types"
import { readSnapshot, readToolData } from "./tool-result"
import { deliverChatMessage } from "./chat-handoff"
import { readIssueSelection, readIssueLink } from "../issue-selection"
import { createContextTracker, contextForHost } from "./context-sync"

export const app = new App({ name: "AgentBoard", version: "0.1.29" }, { availableDisplayModes: ["fullscreen"] })
export const extensions = new OpenAIExtensions(app)
const contextTracker = createContextTracker()

export async function connect(onSnapshot: (snapshot: Snapshot) => void, onError: (message: string) => void) {
  app.ontoolresult = (result) => {
    try {
      const data = readToolData(result)
      if ("projects" in data && "board" in data) onSnapshot(readSnapshot(data))
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause))
    }
  }
  await app.connect(undefined, { timeout: 10000 }).catch((cause: unknown) => {
    throw requestError(cause, "ChatGPT didn’t finish connecting. Retry loading to reconnect.")
  })
  theme()
  if (
    app.getHostContext()?.displayMode === "inline" &&
    app.getHostContext()?.availableDisplayModes?.includes("fullscreen")
  )
    void app.requestDisplayMode({ mode: "fullscreen" }).catch(() => undefined)
}

export async function call<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const mutation = name === "issue_create" || name === "issue_update"
  const data = readToolData(
    await app
      .callServerTool(
        { name, arguments: mutation ? { ...args, receiptOnly: true } : args },
        { timeout: name === "board_read" || name === "project_list" ? 15000 : 65000 },
      )
      .catch((cause: unknown) => {
        throw requestError(cause, "ChatGPT didn’t return the result in time. Refresh before trying the action again.")
      }),
  )
  if (mutation && data.writeCommitted === true && !("board" in data)) {
    const refreshed = await call<Snapshot>("board_read", { projectID: args.projectID }).catch((cause: unknown) => ({
      projects: [],
      suggestions: [],
      board: null,
      writeCommitted: true,
      problem: `${name === "issue_create" ? "Issue created." : "Issue updated."} Board refresh failed. ${cause instanceof Error ? cause.message : String(cause)}`,
    }))
    return {
      ...refreshed,
      ...(typeof data.createdIssueID === "string" ? { createdIssueID: data.createdIssueID } : {}),
    } as T
  }
  return (
    [
      "board_open",
      "board_read",
      "project_connect",
      "issue_create",
      "issue_update",
      "issue_delete",
      "dependency_update",
    ].includes(name)
      ? readSnapshot(data)
      : data
  ) as T
}

function requestError(cause: unknown, timeout: string) {
  if (cause instanceof Error && "code" in cause && cause.code === -32001) return new Error(timeout)
  return cause instanceof Error ? cause : new Error(String(cause))
}

function theme() {
  const context = app.getHostContext()
  Object.entries(hostInsets()).forEach(([side, value]) => {
    document.documentElement.style.setProperty(`--board-host-inset-${side}`, `${value}px`)
  })
  document.documentElement.style.setProperty(
    "--board-composer-height",
    context?.displayMode === "fullscreen" ? "128px" : "0px",
  )
  if (context?.theme) applyDocumentTheme(context.theme)
  if (context?.styles?.variables) {
    applyHostStyleVariables(context.styles.variables)
    // Normalize host theme variables at this boundary; controls only consume our semantic tokens.
    Object.entries({
      "--color-text": "--color-text-primary",
      "--color-surface": "--color-background-primary",
      "--color-surface-secondary": "--color-background-secondary",
      "--color-surface-elevated": "--color-background-primary",
      "--color-background-primary-solid": "--color-background-inverse",
      "--color-border": "--color-border-secondary",
      "--color-border-primary-outline": "--color-border-primary",
      "--color-text-danger-soft": "--color-text-danger",
      "--color-text-warning-surface": "--color-text-warning",
      "--color-ring": "--color-ring-primary",
    }).forEach(([target, source]) => {
      const value = context.styles?.variables?.[source as keyof typeof context.styles.variables]
      if (value) document.documentElement.style.setProperty(target, value)
      if (!value) document.documentElement.style.removeProperty(target)
    })
  }
  if (context?.styles?.css?.fonts) applyHostFonts(context.styles.css.fonts)
}
app.addEventListener("hostcontextchanged", theme)

export function hostInsets() {
  const context = app.getHostContext()
  return {
    top: Math.max(0, context?.safeAreaInsets?.top ?? 0),
    right: Math.max(0, context?.safeAreaInsets?.right ?? 0),
    bottom: Math.max(0, context?.safeAreaInsets?.bottom ?? 0),
    left: Math.max(0, context?.safeAreaInsets?.left ?? 0),
  }
}

export function hostSelections() {
  const deepLink = extensions.deepLink.getCurrent()
  const context = extensions.modelContext?.getCurrent()
  return [
    { source: "link" as const, key: deepLink?.url, selection: readIssueLink(deepLink?.url ?? "") },
    {
      source: "context" as const,
      key: context?.updateId,
      selection: context && !contextTracker.isOwn(context) ? readIssueSelection(context.structuredContent) : undefined,
    },
  ]
}

export function canAttachContext() {
  return !!extensions.modelContext || !!contextForHost({}, app.getHostCapabilities()?.updateModelContext)
}

export async function updateIssueContext(params: Parameters<App["updateModelContext"]>[0]) {
  if (extensions.modelContext) {
    const modelContext = extensions.modelContext
    return contextTracker.update(params.structuredContent, () => modelContext.update(params))
  }
  const supported = contextForHost(params, app.getHostCapabilities()?.updateModelContext)
  if (!supported) throw new Error("This host cannot attach issue context. Copy the issue ID instead.")
  return app.updateModelContext(supported)
}

export async function send(prompt: string, target: "active" | "new") {
  if (extensions.message) {
    const message = extensions.message
    return deliverChatMessage(() =>
      message.send({
        role: "user",
        content: [{ type: "text", text: prompt }],
        _meta: { "openai/message": { target } },
      }),
    )
  }
  if (target === "new") throw new Error("This host does not support new-chat handoff. Use Add to current chat instead.")
  return deliverChatMessage(() =>
    app.sendMessage({
      role: "user",
      content: [{ type: "text", text: prompt }],
    }),
  )
}
