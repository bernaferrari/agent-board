# AgentBoard

AgentBoard puts your [Beads](https://github.com/gastownhall/beads) issues beside your chat in **ChatGPT** or **OpenCode Desktop**. See what’s ready to start, what’s blocked, and what needs your review.

[Set up ChatGPT](docs/setup.md#chatgpt-desktop) · [Set up OpenCode](docs/setup.md#opencode-desktop)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/board-dark.png">
  <img src="assets/board-light.png" alt="Trailhead’s board with offline maps blocked, interrupted downloads in progress, and the tile cache in review." width="100%">
</picture>

Beads is an issue tracker that lives in your project folder. If you already use it, open the folder and your board is ready. Drag a card to change its status and you’ll see the change in the terminal, too.

## What’s holding up offline maps?

The first card in **Blocked** is “Save a region for offline use.” Open it in **List** and you can see why. The app needs to show how big a download will be and pick up where it left off if the connection drops.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/list-dark.png">
  <img src="assets/list-light.png" alt="The selected offline maps issue beside the backlog, with its two prerequisites under Blocked by." width="100%">
</picture>

Switch to **Graph** and follow the arrows back one more step. Both tasks depend on **Cache trail tiles on device**. Reviewing the tile cache is the next step for both.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/graph-dark.png">
  <img src="assets/graph-light.png" alt="The tile cache leads to two download tasks, which both feed into offline maps, testing, and documentation." width="100%">
</picture>

## Bring an issue into chat

- **ChatGPT desktop** — Add the issue to your current chat, or start a new one to discuss a blocker or work on a task.
- **OpenCode Desktop** — Run `/agentboard` and choose **Move to side panel**. Open an issue, choose **Prepare chat draft**, then copy the draft into your conversation.

When the work is ready, move the card to **In review**. Check the result, then choose **Mark done**.

[Installation](docs/setup.md) · [Using AgentBoard](docs/usage.md) · [Development](docs/development.md) · [Original TypeScript desktop](https://github.com/bernaferrari/agent-board/tree/legacy-typescript) · [MIT license](LICENSE)
