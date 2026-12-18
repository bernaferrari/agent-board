<p align="center">
  <img src="assets/opengraph-image.png" alt="AgentBoard" width="100%">
</p>

**This is the original TypeScript desktop.** For ChatGPT or the new OpenCode Desktop, use [AgentBoard on the default branch](https://github.com/bernaferrari/agent-board/tree/agent-board#readme).

Open a project that uses [Beads](https://github.com/gastownhall/beads) to see your issues alongside OpenCode chat. Drag a card to change its status, or open it to review the details and prepare an unsent chat draft.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/board-dark.png">
  <img src="assets/board.png" alt="AgentBoard with an issue open beside the board." width="100%">
</picture>

## Get started

Install Bun **1.4.4** and put the Beads `bd` CLI on your PATH.

```bash
git clone --branch legacy-typescript https://github.com/bernaferrari/agent-board.git
cd agent-board
bun install --frozen-lockfile
bun run dev:desktop
```

1. Open your project in the OpenCode desktop app.
2. Select the project in **Home**, then click **AgentBoard**. You can also open **AgentBoard** from the project’s menu.
3. If the project has no Beads tracker, use the setup prompt to initialize it.

For run controls and notes on upgrading from an older checkout, see [AgentBoard setup and usage](docs/agentboard.md).

## Scan the backlog

Switch to **List** to compare priorities and see which issues are waiting for review.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/list-closed-dark.png">
  <img src="assets/list-closed.png" alt="Issues grouped by status with type and priority visible." width="100%">
</picture>

## Follow a dependency

Open **Graph** to see which issues depend on each other. Drag a node to move it and use the minimap to get back to the rest of the project.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/graph-dark.png">
  <img src="assets/graph.png" alt="A dependency graph with linked issues and an overview map." width="100%">
</picture>

## Credits

AgentBoard builds on [OpenCode](https://github.com/anomalyco/opencode) and [Beads](https://github.com/gastownhall/beads). Its design draws on [OpenAI Symphony](https://github.com/openai/symphony), [Cursor’s agent Kanban](https://github.com/cursor/cookbook/tree/main/sdk/agent-kanban), [Hermes Agent](https://hermes-agent.nousresearch.com/docs/user-guide/features/kanban), and [beads-ui](https://github.com/mantoni/beads-ui).
