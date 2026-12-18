import { expect, test } from "bun:test"
import { mkdtemp, rm, mkdir, realpath } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js"

test("OpenCode launches the built MCP app in its workspace without importing Codex projects or initializing Beads", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "agentboard-opencode-"))
  const cwd = path.join(root, "workspace with spaces")
  const client = new Client({ name: "opencode", version: "2.5.1" })
  try {
    await mkdir(cwd)
    const desktop = path.join(root, "desktop.json")
    await Bun.write(desktop, JSON.stringify({ "electron-saved-workspace-roots": [root] }))
    const config = await Bun.$`bun script/opencode.ts`.json()
    expect(config.experimental.mcp_apps).toBe(true)
    const command = config.mcp.servers.agentboard.command
    await client.connect(
      new StdioClientTransport({
        command: command[0],
        args: command.slice(1),
        cwd,
        env: { HOME: root, AGENTBOARD_DESKTOP_STATE: desktop },
      }),
    )
    const open = (await client.listTools()).tools.find((tool) => tool.name === "board_open")
    expect(config.commands.agentboard.template).toContain(open!.name)
    expect(open?._meta?.ui).toMatchObject({ resourceUri: "ui://agent-board/workspace" })
    const document = (await client.readResource({ uri: "ui://agent-board/workspace" })).contents[0]
    expect(document.mimeType).toBe("text/html;profile=mcp-app")
    expect("text" in document && Buffer.byteLength(document.text)).toBeLessThan(8 * 1024 * 1024)
    for (const name of ["board_open", "project_list"]) {
      const result = CallToolResultSchema.parse(await client.callTool({ name, arguments: {} }))
      expect(result.structuredContent?.suggestions).toEqual([
        { directory: await realpath(cwd), name: "workspace with spaces", tracker: "missing" },
      ])
      expect(result.structuredContent?.projects).toEqual([])
    }
    expect(await Bun.file(path.join(cwd, ".beads/metadata.json")).exists()).toBe(false)
  } finally {
    await client.close()
    await rm(root, { recursive: true, force: true })
  }
})
