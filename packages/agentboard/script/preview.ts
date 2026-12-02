import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js"
import { CallToolRequestSchema } from "@modelcontextprotocol/sdk/types.js"
import { createServer } from "../src/server"
import { createStore } from "../src/store"
import path from "node:path"

const root = path.resolve("../../")
const store = await createStore(
  Bun.env.AGENTBOARD_DATA_DIR ?? path.join(root, "packages/agentboard/build/preview-data"),
)
if (Bun.env.AGENTBOARD_PROJECT_DIRECTORY) await store.connect(Bun.env.AGENTBOARD_PROJECT_DIRECTORY)
const html = await Bun.file(path.join(root, "plugins/agent-board/dist/board.html")).text()
const server = createServer(store, html, {
  ...(Bun.env.AGENTBOARD_PREVIEW_FOLDER !== undefined
    ? { chooseFolder: async () => Bun.env.AGENTBOARD_PREVIEW_FOLDER || null }
    : {}),
})
const client = new Client({ name: "agentboard-preview", version: "1.0.0" })
const transport = InMemoryTransport.createLinkedPair()
await server.connect(transport[0])
await client.connect(transport[1])
const host = await Bun.build({ entrypoints: ["test/host.ts"], target: "browser", minify: true })
if (!host.success) throw new Error(host.logs.join("\n"))
const captures: unknown[] = []
const listener = Bun.serve({
  hostname: "127.0.0.1",
  idleTimeout: 90,
  port: Number(Bun.env.AGENTBOARD_PREVIEW_PORT ?? 4319),
  async fetch(request) {
    const url = new URL(request.url)
    if (url.pathname === "/board")
      return new Response(
        // Test-only slow motion makes interrupted exits observable through UI automation.
        url.searchParams.has("motionProbe")
          ? html.replace(
              "</head>",
              '<style>@media (prefers-reduced-motion: no-preference){.modal.details-modal,.modal-overlay.sheet-overlay,.workspace-board{transition-duration:2400ms!important}}</style></head>',
            )
          : html,
        { headers: { "Content-Type": "text/html" } },
      )
    if (url.pathname === "/host.js")
      return new Response(host.outputs[0], { headers: { "Content-Type": "application/javascript" } })
    if (url.pathname === "/tool" && request.method === "POST") {
      const params = CallToolRequestSchema.shape.params.parse(await request.json())
      return Response.json(
        await client.callTool(params, undefined, { timeout: params.name === "project_choose_folder" ? 65000 : 60000 }),
      )
    }
    if (url.pathname === "/capture" && request.method === "POST") {
      captures.push(await request.json())
      return Response.json({ ok: true })
    }
    if (url.pathname === "/captures") return Response.json(captures)
    const controls = url.searchParams.has("themeControls")
      ? '<nav aria-label="Test host themes" style="height:40px;display:flex;gap:8px;align-items:center;padding:0 8px;font:14px system-ui;background:#eee;color:#222"><span>Test host:</span><button data-theme="light">Light fallback</button><button data-theme="dark">Dark fallback</button><button data-theme="light" data-palette="host">Host light</button><button data-theme="dark" data-palette="host">Host dark</button></nav>'
      : ""
    const contextControls = url.searchParams.has("contextControls")
      ? '<nav aria-label="Test host issue context" style="height:40px;display:flex;gap:8px;align-items:center;padding:0 8px;font:12px system-ui"><input aria-label="Linked project ID" data-context-project><input aria-label="Linked issue ID" data-context-issue><button data-issue-context>Apply linked issue</button></nav>'
      : ""
    const composer = url.searchParams.has("composer")
      ? '<aside aria-label="Test host composer" style="position:fixed;right:16px;bottom:16px;width:min(420px,calc(100vw - 32px));height:104px;box-sizing:border-box;padding:12px;background:#302e34;color:#fff;border:1px dashed #a5a0ad;border-radius:16px;font:12px system-ui;z-index:100"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span>Test host composer</span><button data-composer-expand aria-expanded="false">Expand test composer</button></div><textarea aria-label="Test composer input" placeholder="Type here to check the host stays usable" style="box-sizing:border-box;display:block;margin-top:8px;width:100%;height:calc(100% - 32px);resize:none;background:#302e34;color:#fff;border:0"></textarea></aside>'
      : ""
    return new Response(
      `<!doctype html><html lang="en"><title>AgentBoard test host</title><body style="margin:0">${controls}${contextControls}<iframe title="AgentBoard" style="display:block;width:100vw;height:calc(100vh - ${(controls ? 40 : 0) + (contextControls ? 40 : 0)}px);border:0"></iframe>${composer}<script type="module" src="/host.js"></script></body></html>`,
      { headers: { "Content-Type": "text/html" } },
    )
  },
})
console.log(`AgentBoard MCP test host: ${listener.url}`)
