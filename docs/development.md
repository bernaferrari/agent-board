# Running AgentBoard locally

The desktop starts a local Bun process over stdio. It serves the board and runs Beads in the project you select. [Architecture](architecture.md) covers the boundaries between the app and its hosts.

The React workspace uses OpenAI's theme styles and controls, shadcn's Base UI selects (`b0` / base-nova), and Base UI sheets and follows ChatGPT's live theme, including host colors, fonts, focus rings, corner radii and shadows. All views and dialogs use the host's semantic tokens; OpenAI's official stylesheet supplies light/dark defaults when a host omits tokens. There is no separate OpenCode theme or board palette.

Fullscreen keeps a 440 × 128 pixel area clear at the bottom right for the host's floating composer while retaining usable space on the left. Narrow panels reserve the bottom across the full width. Larger host-reported bottom insets increase clearance live; top and side insets also apply. Menus and selects stay within the same safe area, and the graph overview and floating feedback sit on the left. The installed MCP Apps SDK exposes safe-area insets, but no composer rectangle, so actual native composer sizes still require host verification.

Large boards show progress in the project picker while you browse. Choosing another project cancels the previous load and opens your latest selection. AgentBoard transfers their data in compressed pages and checks Dolt’s working-set revision before reusing a large board. For an embedded tracker it looks for a compatible Beads executable on the desktop PATH. Existing server trackers use the configured PATH executable.

## ChatGPT desktop project paths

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
bun run validate
bun script/smoke.ts
bun script/check-ui.ts
AGENTBOARD_PROJECT_DIRECTORY=/absolute/path/to/project bun run preview
```

The browser check launches Chrome against an isolated temporary Beads project. It exercises both host layouts, search, keyboard navigation, quick entry, scrolling, cancelled drops and long issue titles. Set `AGENTBOARD_BROWSER=chromium` to use Playwright’s installed Chromium instead.

The preview uses the official MCP Apps `AppBridge` with the real MCP server and Beads. It runs only on loopback, is a development test host, and is excluded from the plugin archive. `bun run dev` exposes the UI build for development, but the UI needs an MCP Apps host to connect.

Open the preview with `?themeControls=1` to switch live between light/dark defaults and deliberately distinct sample host tokens. These controls belong to the test host and are excluded from the plugin UI. Verify the Board, List, Graph and dialogs, including an unsaved draft, without reloading between theme changes.

Add `&composer` to exercise a labeled test composer overlay at the bottom right. Expand it to verify live bottom-inset updates, or add `&insets` to check all four host safe areas. This simulates occlusion; it does not capture native Codex UI.

The integration suite creates an isolated temporary Beads tracker, exercises issue/dependency mutations through MCP, verifies status projections and layout persistence, and stops its test Dolt server afterward. UI verification uses the same preview test host and the browser checks documented below. Actual desktop entrypoint placement and new-chat creation must also be checked in ChatGPT desktop; browser-host verification alone does not establish those behaviors.

See [architecture and migration](architecture.md) for the local runtime boundaries and the source transformation, and [desktop verification](desktop-verification.md) for the host checks.

## Source layout

```text
packages/agentboard/          MCP server, Beads adapter, React UI and integration tests
plugins/agent-board/          Portable ChatGPT plugin and workflow skills
.agents/plugins/             Local marketplace definition
releases/                    Generated private plugin archive
```

## Packaging

From the repository root, run `bun run build` followed by `bun run package`. The versioned ZIP in `releases/` includes the bundled server, HTML, manifests, icon, license and workflow skills. Extract it to use the local plugin installer. The host still needs Bun and Beads.
