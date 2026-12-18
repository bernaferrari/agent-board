import path from "node:path"

const server = path.resolve(import.meta.dir, "../../../plugins/agent-board/dist/server.js")
if (!(await Bun.file(server).exists())) throw new Error("Run bun run build before generating the OpenCode config.")

console.log(
  JSON.stringify(
    {
      $schema: "https://opencode.ai/config.json",
      experimental: { mcp_apps: true },
      mcp: {
        servers: {
          agentboard: { type: "local", command: [Bun.which("bun") ?? process.execPath, server, "--opencode"] },
        },
      },
    },
    null,
    2,
  ),
)
