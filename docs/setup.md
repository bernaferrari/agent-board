# Set up AgentBoard

You’ll need [Bun](https://bun.sh/) 1.3.13 or newer and the [Beads CLI](https://github.com/gastownhall/beads) (`bd` 0.62 or newer) with a version of Dolt that works with your tracker. Both commands must be available to your desktop app.

Build once, then follow the steps for [ChatGPT](#chatgpt-desktop) or [OpenCode](#opencode-desktop).

```sh
git clone https://github.com/bernaferrari/agent-board.git
cd agent-board
bun install --frozen-lockfile
bun run build
```

Keep this folder in place. Your projects can live anywhere on the same computer.

## ChatGPT desktop

[Build AgentBoard](#set-up-agentboard) first.

Use a local desktop environment with the `codex` plugin commands available. From the folder you just built, run

```sh
codex plugin marketplace add .
codex plugin add agent-board@agentboard-desktop
```

1. Open **AgentBoard Workspace** from the plugin menu or a chat. Restart the desktop app if it hasn’t appeared yet.
2. Search for your project. On macOS you can also use **Open folder**. On any platform you can enter the full folder path.
3. Choose **Open board**, then select a card. **Add to current chat** attaches context without sending a message. **Work on issue** asks a new chat to start work.

AgentBoard needs local folders. Cloud projects and remote workspaces don’t have a path it can use.

## OpenCode Desktop

[Build AgentBoard](#set-up-agentboard) first.

Use an [OpenCode Desktop v2 build](https://github.com/anomalyco/opencode/tree/dev/packages/desktop) with experimental MCP Apps. The terminal alone can connect to the tools, but you need the desktop window to see the board.

1. In the AgentBoard checkout, run `bun run opencode:config`. It prints settings for your computer and leaves your files unchanged.
2. In the project you want to work on, create `opencode.json` with that output. If the file exists, merge `experimental.mcp_apps`, `commands.agentboard`, and `mcp.servers.agentboard` into your existing settings. Leave the server’s working directory unset so OpenCode supplies the current project.
3. Run `opencode mcp list` in that project. Look for `agentboard` marked connected.
4. In desktop chat, run `/agentboard`. This asks the model to open the board and uses a model turn. OpenCode may ask you to allow the tool call.
5. Choose the project. Select **Move to side panel** above the board to keep it next to chat.

OpenCode’s embedded board can prepare a draft. To send it, choose **Select all**, copy with ⌘C or Ctrl+C, and paste it into chat.

## If the board doesn’t open

- **No tracker yet?** Choose **Set up board** and review the setup request before sending it. Once setup finishes, choose **Check for board**. Browsing folders never initializes a tracker.
- **Existing tracker fails to load?** Run `bd list` in the project using the CLI version that created the tracker. For a legacy server tracker, set `environment.BD_BIN` under `mcp.servers.agentboard` to that executable’s absolute path. Leave the existing tracker intact.
- **Moved the checkout?** Regenerate your OpenCode settings. They contain absolute paths.
- **Different project lists?** OpenCode starts with the current workspace and stores its own choices in `~/.agentboard/opencode`. ChatGPT suggests saved local desktop folders. Both read the same issues when you choose the same folder.

[Back to AgentBoard](../README.md) · [Using the board](usage.md)
