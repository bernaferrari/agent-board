<h1 align="center">
  <img src="plugins/agent-board/assets/icon.svg" width="56" height="56" alt=""><br>
  AgentBoard
</h1>

<p align="center">
  A board for the issues you and your coding agent work on together.<br>
  Open it beside your chat in <strong>ChatGPT</strong> or <strong>OpenCode Desktop</strong>.
</p>

<p align="center">
  <a href="docs/setup.md"><strong>Get started</strong></a> &nbsp;·&nbsp;
  <a href="docs/usage.md">User guide</a> &nbsp;·&nbsp;
  <a href="docs/development.md">Development</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/board-dark.png">
  <img src="assets/board-light.png" alt="A board with five columns. Each issue shows its priority, a short description and a lock count if it’s blocked." width="100%">
</picture>

AgentBoard reads the [Beads](https://github.com/gastownhall/beads) issues in your project folder. Drag a card into **In review** and your agent sees the new status in Beads. When your agent closes an issue, it shows up in **Done**.

## Pick up an issue

Search by title or ID in **List**. Open a row to read the description, check what’s blocking it, or leave a note. The rest of the list stays in view.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/list-dark.png">
  <img src="assets/list-light.png" alt="The offline maps guide is open beside the list. It’s waiting on the ability to save a region for offline use." width="100%">
</picture>

## Find what to do first

Follow the arrows in **Graph** to see which tasks depend on each other. Here, both download tasks need the same tile cache. Reviewing that one change can unblock both.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/graph-dark.png">
  <img src="assets/graph-light.png" alt="Cache trail tiles on device leads to two download tasks. Both lead to Save a region for offline use." width="100%">
</picture>

## Bring the issue into chat

**[ChatGPT desktop](docs/setup.md#chatgpt-desktop)**<br>
Choose **Add to current chat** to discuss the issue, or **Work on issue** to start a new chat with the details attached.

**[OpenCode Desktop](docs/setup.md#opencode-desktop)**<br>
On a v2 build with MCP Apps enabled, run `/agentboard` and choose **Move to side panel**. Choose **Draft** on a card, copy the selected text, and paste it into your conversation.

---

[Original TypeScript desktop app](https://github.com/bernaferrari/agent-board/tree/legacy-typescript) · [MIT license](LICENSE)
