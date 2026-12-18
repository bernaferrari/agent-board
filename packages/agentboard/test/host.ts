import { AppBridge, PostMessageTransport } from "@modelcontextprotocol/ext-apps/app-bridge"
import { CallToolResultSchema, McpError } from "@modelcontextprotocol/sdk/types.js"
import type { McpUiStyles } from "@modelcontextprotocol/ext-apps"

// Deliberately distinct sample tokens expose any hardcoded widget colors.
const palettes = {
  light: {
    "--color-background-primary": "#faf8f4",
    "--color-background-secondary": "#eeeae2",
    "--color-background-inverse": "#242124",
    "--color-background-disabled": "#e7e2dc",
    "--color-background-info": "#dbe8fa",
    "--color-text-primary": "#242124",
    "--color-text-secondary": "#66606a",
    "--color-text-tertiary": "#746c76",
    "--color-text-inverse": "#faf8f4",
    "--color-text-disabled": "#777078",
    "--color-text-info": "#265a9c",
    "--color-text-danger": "#ac2929",
    "--color-text-warning": "#875209",
    "--color-text-success": "#226b47",
    "--color-border-primary": "#a9a2ac",
    "--color-border-secondary": "#d4ccd5",
    "--color-ring-primary": "#514455",
    "--border-radius-sm": "9px",
    "--border-radius-md": "11px",
    "--border-radius-lg": "15px",
    "--font-sans": "Georgia, serif",
    "--font-weight-medium": "500",
    "--shadow-sm": "0 2px 3px #24212414",
  },
  dark: {
    "--color-background-primary": "#211e27",
    "--color-background-secondary": "#302b38",
    "--color-background-inverse": "#f4eff9",
    "--color-background-disabled": "#383240",
    "--color-background-info": "#293751",
    "--color-text-primary": "#f4eff9",
    "--color-text-secondary": "#c1b6cd",
    "--color-text-tertiary": "#a99cb9",
    "--color-text-inverse": "#211e27",
    "--color-text-disabled": "#a397ae",
    "--color-text-info": "#8bbafa",
    "--color-text-danger": "#ff9a9a",
    "--color-text-warning": "#ecc078",
    "--color-text-success": "#86d6ad",
    "--color-border-primary": "#887c96",
    "--color-border-secondary": "#55495f",
    "--color-ring-primary": "#d5c1e3",
    "--border-radius-sm": "9px",
    "--border-radius-md": "11px",
    "--border-radius-lg": "15px",
    "--font-sans": "Georgia, serif",
    "--font-weight-medium": "500",
    "--shadow-sm": "0 2px 3px #00000040",
  },
} satisfies Record<string, Partial<McpUiStyles>>

const frame = document.querySelector<HTMLIFrameElement>("iframe")!
const inline = new URLSearchParams(location.search).has("opencode")
const bridge = new AppBridge(
  null,
  { name: inline ? "opencode" : "AgentBoard test host", version: "1.0.0" },
  inline
    ? { serverTools: {}, serverResources: {}, openLinks: {}, logging: {} }
    : {
        serverTools: {},
        ...(new URLSearchParams(location.search).has("noContext")
          ? {}
          : {
              updateModelContext: {
                text: {},
                ...(new URLSearchParams(location.search).has("textContextOnly") ? {} : { structuredContent: {} }),
              },
            }),
        message: { text: {} },
        openLinks: {},
        experimental: new URLSearchParams(location.search).has("basicHost")
          ? {}
          : { "openai/message": {}, "openai/modelContext": {} },
      },
  {
    hostContext: inline
      ? {
          theme: "light",
          displayMode: "inline",
          availableDisplayModes: ["inline"],
          platform: "desktop",
          containerDimensions: { maxHeight: Math.min(window.innerHeight, 640) },
        }
      : {
          theme: new URLSearchParams(location.search).get("theme") === "dark" ? "dark" : "light",
          displayMode: "fullscreen",
          availableDisplayModes: ["fullscreen"],
          safeAreaInsets: new URLSearchParams(location.search).has("insets")
            ? { top: 24, right: 20, bottom: 180, left: 12 }
            : { top: 0, right: 0, bottom: 0, left: 0 },
        },
  },
)

if (inline) {
  frame.setAttribute("sandbox", "allow-scripts allow-forms")
  frame.allow = "clipboard-read 'none'; clipboard-write 'none'"
  frame.style.height = "160px"
  bridge.onsizechange = ({ height }) => {
    if (height) frame.style.height = Math.min(height, 640) + "px"
  }
}

const calls = { read: 0, handshake: 0 }
async function tool(params: Record<string, unknown>) {
  if (params.name === "board_read" || params.name === "project_list") {
    calls.read += 1
    const failure = new URLSearchParams(location.search).get("toolFailure")
    if (failure === "always" || (failure === "once" && calls.read === 1))
      return { content: [{ type: "text" as const, text: "Test host cannot read the workspace." }], isError: true }
    if (new URLSearchParams(location.search).has("stallTool")) await new Promise(() => {})
  }
  const result = CallToolResultSchema.parse(
    await (
      await fetch("/tool", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
      })
    ).json(),
  )
  if (new URLSearchParams(location.search).has("emptyResult")) return { content: [] }
  if (new URLSearchParams(location.search).has("textOnly")) return { ...result, structuredContent: undefined }
  return result
}
bridge.oncalltool = tool
bridge.onmessage = async (params) => {
  if (new URLSearchParams(location.search).has("messageCancel"))
    throw new McpError(-32000, "Follow-up message was not confirmed")
  await fetch("/capture", { method: "POST", body: JSON.stringify({ kind: "message", params }) })
  return new URLSearchParams(location.search).has("messageFailure") ? { isError: true } : {}
}
bridge.onopenlink = async (params) => {
  await fetch("/capture", { method: "POST", body: JSON.stringify({ kind: "link", params }) })
  return {}
}
bridge.onupdatemodelcontext = async (params) => {
  await fetch("/capture", { method: "POST", body: JSON.stringify({ kind: "context", params }) })
  const updateId = crypto.randomUUID()
  if (!new URLSearchParams(location.search).has("basicHost"))
    bridge.setHostContext({ "openai/modelContext": { ...params, updateId } })
  return { _meta: { "openai/modelContext": { updateId } } }
}
bridge.oninitialized = async () => {
  if (new URLSearchParams(location.search).has("skipInitialResult")) return
  await bridge.sendToolInput({ arguments: {} })
  await bridge.sendToolResult(await tool({ name: "board_open", arguments: {} }))
}
const transport = new PostMessageTransport(frame.contentWindow!, frame.contentWindow!)
await bridge.connect(transport)
const forward = transport.onmessage
transport.onmessage = (message, extra) => {
  if ("method" in message && message.method === "ui/initialize") {
    calls.handshake += 1
    const stall = new URLSearchParams(location.search).get("stallHandshake")
    if (stall === "1" || (stall === "once" && calls.handshake === 1)) return
  }
  if ("method" in message && message.method === "ui/message")
    void fetch("/capture", { method: "POST", body: JSON.stringify({ kind: "wire-message", params: message.params }) })
  forward?.(message, extra)
}
if (inline) {
  const policy =
    "default-src 'none'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: data:; style-src 'self' 'unsafe-inline' blob: data:; img-src 'self' data: blob:; font-src 'self' data: blob:; worker-src 'self' blob:; form-action 'none'; base-uri 'self'"
  frame.srcdoc =
    '<!doctype html><meta http-equiv="Content-Security-Policy" content="' +
    policy +
    '">' +
    (await (await fetch("/board")).text())
}
if (!inline) frame.src = new URLSearchParams(location.search).has("motionProbe") ? "/board?motionProbe" : "/board"

document.querySelector<HTMLButtonElement>("[data-issue-context]")?.addEventListener("click", () => {
  const projectID = document.querySelector<HTMLInputElement>("[data-context-project]")!.value
  const issueID = document.querySelector<HTMLInputElement>("[data-context-issue]")!.value
  bridge.setHostContext({
    "openai/modelContext": { updateId: crypto.randomUUID(), structuredContent: { agentboard: { projectID, issueID } } },
  })
})

document.querySelector<HTMLButtonElement>("[data-composer-expand]")?.addEventListener("click", (event) => {
  const button = event.currentTarget as HTMLButtonElement
  const expanded = button.getAttribute("aria-expanded") !== "true"
  button.setAttribute("aria-expanded", String(expanded))
  button.textContent = expanded ? "Shrink test composer" : "Expand test composer"
  button.closest<HTMLElement>("aside")!.style.height = expanded ? "200px" : "104px"
  bridge.setHostContext({ safeAreaInsets: { top: 0, right: 0, bottom: expanded ? 224 : 0, left: 0 } })
})

document.querySelectorAll<HTMLButtonElement>("[data-theme]").forEach((button) => {
  button.addEventListener("click", () => {
    const theme = button.dataset.theme === "dark" ? "dark" : "light"
    bridge.setHostContext({
      theme,
      styles: {
        // The SDK's mapped type requires every key; hosts may supply a subset.
        variables: (button.dataset.palette === "host"
          ? palettes[theme]
          : Object.fromEntries(Object.keys(palettes[theme]).map((key) => [key, ""]))) as McpUiStyles,
      },
    })
  })
})
