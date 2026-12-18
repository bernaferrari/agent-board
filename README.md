# AgentBoard for ChatGPT and OpenCode Desktop

Open your local [Beads](https://github.com/steveyegge/beads) issues in [ChatGPT desktop](#chatgpt-desktop) or [OpenCode Desktop (Rust)](#opencode-desktop-rust). Both use the same MCP app. The [original TypeScript desktop](https://github.com/bernaferrari/agent-board/tree/legacy-typescript) remains available as a standalone fork.

The plugin has three synchronized views: **Board**, **List**, and **Graph**. Beads owns issue status, priority, notes and dependencies. The desktop host owns conversations and model execution. The plugin runs locally over stdio and requires no API key, OpenCode server, Electron shell or hosted service.

## OpenCode Desktop (Rust)

Use an [OpenCode v2 desktop build](https://github.com/anomalyco/opencode/tree/dev/packages/desktop) with experimental MCP Apps, Bun and a compatible Beads CLI. From the root of the `agent-board` checkout, run

```sh
bun install --frozen-lockfile
bun run build
bun run opencode:config
```

Merge the printed `experimental.mcp_apps`, `commands.agentboard` and `mcp.servers.agentboard` settings into the target project's `opencode.json`. Keep other settings intact. The command prints absolute paths and leaves your config alone. Regenerate them if you move the checkout. Keep the server's working directory unset so OpenCode supplies the current workspace.

Run `opencode mcp list` in the target project to check the connection. Run `/agentboard` in chat to ask the model to call `board_open`. This uses a model turn. Choose the workspace in the inline board. Select **Move to side panel** above it to keep the board open beside your conversation. OpenCode may ask for tool permissions. **Prepare chat draft** loads the selected issue and gives you text to paste. Use **Select all** and copy with ⌘C or Ctrl+C in Rune’s sandbox. The Rust host currently supports inline apps and rejects direct messages and context updates. A CLI connection alone cannot display the board.

OpenCode suggestions come from the workspace and its own saved choices. State defaults to `~/.agentboard/opencode`. For a legacy server tracker, set `environment.BD_BIN` on the local MCP server to the absolute path of a compatible Beads binary. Opening a folder never migrates or initializes a tracker.

## ChatGPT desktop

The React workspace uses OpenAI's theme styles and controls, shadcn's Base UI selects (`b0` / base-nova), and Base UI sheets and follows ChatGPT's live theme, including host colors, fonts, focus rings, corner radii and shadows. All views and dialogs use the host's semantic tokens; OpenAI's official stylesheet supplies light/dark defaults when a host omits tokens. There is no separate OpenCode theme or board palette.

Fullscreen keeps a 440 × 128 pixel area clear at the bottom right for the host's floating composer while retaining usable space on the left. Narrow panels reserve the bottom across the full width. Larger host-reported bottom insets increase clearance live; top and side insets also apply. Menus and selects stay within the same safe area, and the graph overview and floating feedback sit on the left. The installed MCP Apps SDK exposes safe-area insets, but no composer rectangle, so actual native composer sizes still require host verification.

Large boards show progress in the project picker while you browse. Choosing another project cancels the previous load and opens your latest selection. AgentBoard transfers their data in compressed pages and checks Dolt’s working-set revision before reusing a large board. For an embedded tracker it looks for a compatible Beads executable on the desktop PATH. Existing server trackers use the configured PATH executable.

### Install locally

Requires Bun 1.3.13 or newer, Beads 0.62 or newer with its Dolt runtime, and ChatGPT desktop in a local execution environment.

```sh
bun install
bun run build
codex plugin marketplace add .
codex plugin add agent-board@agentboard-desktop
```

The `codex` command is the desktop host's plugin management CLI. The portable plugin is in `plugins/agent-board`; `.agents/plugins/marketplace.json` makes it discoverable from this repository. Restart the desktop app if the new plugin does not appear in the Plugins Directory. Open **AgentBoard Workspace** from the plugin's navigation or chat entrypoint. The first screen lists your saved local project paths automatically. Search by name or path and click a project to open its board. **Open folder** uses a native folder chooser on macOS. You can also drop a folder link or use the secondary path entry. Rows say **Open board**, **Set up board**, or **Folder unavailable** and use distinct icons. New folders have a setup screen that sends a request to ChatGPT and lets you check for the board afterward. Merely listing or selecting a new folder never initializes it.

The project list scrolls inside the chooser, leaving search and **Open folder** reachable above the composer. On macOS, Open folder presents a native folder chooser. Drop a local folder link into the drop area to open it; manual path entry is available under **Enter folder path**. Browser security can hide Finder paths, in which case use the chooser. **With boards** shows only folders where a tracker was found, preserving desktop order. Arrow Down moves from search into the list; arrows, Home and End navigate projects. Enter opens a single search match, and Escape clears search. Invalid folder paths show an inline error and return focus to the path field.

For a private portable archive:

```sh
bun run package
```

This writes `releases/agent-board-0.1.33.zip`, including the bundled server, self-contained HTML, manifests, icon, license and workflow skills. The archive needs no dependency installation after extraction; Bun and Beads remain host prerequisites. Use the local plugin installation flow for stdio packages. Account upload by itself cannot provide a local runtime to web or mobile clients.

## Work with a project

- **Create and edit** issues. Choose **New issue**, enter a title in the quick composer and press Enter or **Create** for one-step creation. The pencil button (**Add issue details**) opens the compact editor; the title, type, priority and description are visible together. Quick titles remain associated with their project when switching folders. Closing the editor keeps a changed draft within the current workspace session; **Resume draft** restores it. Press **N** for a new issue and **/** to search; Cmd/Ctrl+Enter saves a draft. Saving a new issue opens its sheet immediately. Use **Preview** to check Markdown before saving. **Create & chat** creates one issue and opens it in a new conversation on supported hosts. **More creation options → Plan in chat** sends an unsaved draft for planning while preserving it here. **Import text** appends a Markdown/text file to the description. The split-button menu also holds discarding. Optional labels support adding and removing tags without changing unrelated labels.
- **Move** cards through To do → In progress → In review → Done by dragging or using **Status** in the issue sheet. A separate **Blocked** lane shows To do work waiting on prerequisites; it returns to To do when they are resolved. Blocked is a derived view, not a status drop destination. Reorder cards or lanes by dragging; a full-size preview follows the grabbed point and shows the insertion slot. Escape cancels a drag. Alt+Up/Down moves a focused card and Alt+Left/Right moves a focused lane. Visual order is saved per project without changing Beads data. Selecting a priority/title sort under **Board options** overrides manual card order until another reorder.
- **Inspect** issues by clicking anywhere on a card. Type and `P0`–`P4` priority badges remain visible above readable titles; description previews are optional under **Board options → Show card previews**. Fixed-width lanes scroll horizontally and keep their drop destinations while filtering or opening the sheet. The nonmodal right sheet starts below the full-width toolbar on desktop and becomes modal below 660 pixels, with previous/next issue controls. **Status**, **Type** and **Priority** are labeled, editable fields. **Blocked by** names unfinished prerequisites and **Blocks** names dependents. Empty dependency sections stay hidden; **More issue actions → Add dependency** reveals the picker. Dates remain visible; **Issue data** holds raw fields.
- **Change status** with the sheet's Status selector or drag a card to its lane. Review issues offer **Mark done**, closed issues **Reopen issue**, and deferred issues **Resume issue**. **Work on issue** asks a new chat to implement ready work; **Discuss blockers** starts a discussion without requesting implementation or status changes. **Add to current chat** attaches issue context without sending a message. Hosts without new-chat support show that attachment action directly. The receiving chat verifies the local project before implementation.
- **Notes** keeps discussion with the issue. Its footer switches to **Add note**; Cmd/Ctrl+Enter saves, and closing the sheet preserves an unsaved note within the workspace session.
- **Delete** an issue from **More issue actions → Delete issue…**. The confirmation names the issue/project and explains linked relationships. Deletion is permanent; Cancel or Escape keeps the issue. It removes that issue's notes, links and reported activity, while retaining other issues. To retain completed history, use Done instead.
- **Activity** shows durable progress and results reported by the chat agent, with verified chat/artifact links when available. Reports do not change status. Selected issues supply context for the next chat message; composer mentions resolve fresh issue data. Hosts receive only supported context formats. See [host integration](docs/host-integration.md) for capabilities and limits.
- **Graph** opens with **All issues**. Choose **Connected issues** to focus on connected work; the graph shows its displayed and total counts explicitly. Nodes show issue IDs, type and priority. Solid arrows point from prerequisites to dependents; dashed lines show parent relationships and dotted lines show other links. Search retains immediate related issues, marked separately from matches, with an option to hide them. Use the overview map or scroll to pan, fit the graph, drag nodes or use Shift+arrow keys, and retain the saved layout across restarts. Selecting an issue highlights its immediate connections. Cyclic imported relationships remain in a bounded layout.
- **Drop a brief** onto the board or draft: plain text and one `.md`/`.txt` file fill a reviewable draft. Add brief in the editor provides the same import without dragging. Drops never create issues automatically. Dropping into a populated draft appends context and keeps its existing fields.
- **List** groups compact rows by workflow status and supports direct status changes. **Filters** combine work status (including Ready to start, Blocked, In review and Deferred), issue type and epic scope with completion counts. Direct filter buttons replace nested selectors, and removable chips identify each active filter. Sorting lives under Board options; Manual preserves saved card order. Missing imported types appear as Unspecified rather than Task. The board uses a native horizontal scrollbar when columns overflow. Opening an issue reveals its card beside the sheet; an issue outside the current filters offers Show on board. Board lanes remain stable even for a single match; dragging stays available. Ready to start excludes unfinished prerequisites, manual blocks, scheduled deferrals and custom statuses. Deferred and custom statuses remain visible in their own groups; editing notes or content preserves them. An explicit workflow status change resumes work by clearing its deferral. Search shows matching and total counts and always applies to the whole dataset.
- **Board options** holds Refresh and a short usage guide. Changes made through `bd` are picked up by Refresh or the visible board's refresh (15 seconds for small boards, at most once a minute for boards over 500 issues).

Needs Review is represented by the `agentboard:review` label on a Beads `in_progress` issue. Moving to another column removes that label. This keeps the workflow compatible with Beads' standard statuses. Completion is explicit; the plugin does not infer success from a chat ending.

## Desktop project paths

The local server reads saved desktop paths automatically and returns them through `project_list` and board snapshots. The first screen is a searchable list with compact sidebar-style rows and explicit opening and failure states. Search is focused on arrival; Enter opens a single matching project. **Refresh project list** rereads desktop preferences. Paths are normalized and deduplicated; names and order follow the desktop sidebar. Connected folders retain their position, and extra paths appear afterward. Folder names provide a fallback when no saved display name exists. Listing performs only bounded shallow checks for the root and `.beads` directory. It never starts Beads, reads issues or initializes a tracker.

The reader is a compatibility adapter for `$CODEX_HOME/.codex-global-state.json` (default `~/.codex/.codex-global-state.json`), using `local-projects` root paths and display names with `project-order`, or legacy `electron-saved-workspace-roots` and root labels when the modern collection is absent. This is a desktop preferences format, not a public SDK API, and may change with desktop updates. The preferences file is never modified; only paths and display names leave the reader. Missing or malformed state leaves manual paths and connected folders available. `AGENTBOARD_DESKTOP_STATE` overrides the file for development and testing.

`project_import` remains available as a fallback for agent-supplied paths from the host's `list_projects` tool. There is no import round trip in the normal UI. The plugin stores only folder paths, not ChatGPT project IDs, and connects a folder only when the user chooses it. Opening AgentBoard without a project ID shows the project list first, so a large or unavailable last-selected tracker cannot hold up navigation. An explicit connected project ID opens that board directly. The header switches projects through a compact popover in the same desktop order.

Cloud ChatGPT projects have no local filesystem path. Projects on remote hosts are excluded. Hosts without `list_projects` can still use manual paths. A dragged folder can be used only when the host supplies its path as text or a local file URI; a browser File object alone does not reveal an absolute folder path.

## Development and verification

```sh
cd packages/agentboard
bun typecheck
bun test
bun run build
AGENTBOARD_PROJECT_DIRECTORY=/absolute/path/to/project bun run preview
```

The preview uses the official MCP Apps `AppBridge` with the real MCP server and Beads. It runs only on loopback, is a development test host, and is excluded from the plugin archive. `bun run dev` exposes the UI build for development, but the UI needs an MCP Apps host to connect.

Open the preview with `?themeControls=1` to switch live between light/dark defaults and deliberately distinct sample host tokens. These controls belong to the test host and are excluded from the plugin UI. Verify the Board, List, Graph and dialogs, including an unsaved draft, without reloading between theme changes.

Add `&composer` to exercise a labeled test composer overlay at the bottom right. Expand it to verify live bottom-inset updates, or add `&insets` to check all four host safe areas. This simulates occlusion; it does not capture native Codex UI.

The integration suite creates an isolated temporary Beads tracker, exercises issue/dependency mutations through MCP, verifies status projections and layout persistence, and stops its test Dolt server afterward. UI verification uses the same preview test host and the browser checks documented below. Actual desktop entrypoint placement and new-chat creation must also be checked in ChatGPT desktop; browser-host verification alone does not establish those behaviors.

See [architecture and migration](docs/architecture.md) for the local runtime boundaries and the source transformation, and [desktop verification](docs/desktop-verification.md) for the host checks.

## Source layout

```text
packages/agentboard/          MCP server, Beads adapter, React UI and integration tests
plugins/agent-board/          Portable ChatGPT plugin and workflow skills
.agents/plugins/             Local marketplace definition
releases/                    Generated private plugin archive
```

The shared desktop app is on `agent-board`. The original OpenCode-based app remains in the `legacy-typescript` branch and Git history. The MIT attribution is preserved.


The component system uses shadcn with Base UI and Lucide icons. ChatGPT/Codex supplies colors and fonts through the host theme bridge; its component styling does not dictate the board. The OpenAI UI component package is removed. Pinned MCP Apps and OpenAI Extensions SDKs continue to handle tool calls, host context, and chat integration.

The issue sheet keeps its header compact: **Edit** remains visible, and **More issue actions** contains labeled Previous/Next navigation. **Issue data** is a separate read-only tab with **Copy JSON**, so technical fields do not interrupt Details.
