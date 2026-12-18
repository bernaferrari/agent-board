# Using AgentBoard

## Pick the next issue

Open **Filters** and choose **Ready to start** to hide work that’s blocked or scheduled for later. Narrow the results by issue type or epic, or press `/` to search across the project. **Board options** lets you sort by priority, title or your own order.

| View | What to try |
| --- | --- |
| Board | Drag a card to change its status. Reorder cards within a lane to plan your day. |
| List | Scan issues by status. Open a row to edit the issue while keeping the backlog in view. |
| Graph | Choose **Connected issues** to hide isolated tasks. Select a node to highlight its neighbors. |

On a touchscreen, swipe across the board to change lanes or scroll within a lane. Drag the dotted handle on a card or lane to move it. Release outside the board to cancel.

All three views share the same Beads tracker. If someone changes an issue in the terminal, use **Board options → Refresh** or wait for the next automatic refresh.

## Create an issue

Choose **New issue** or press `N`. Type a title and press Enter to create a task. Use the pencil button to add a description, type, priority or labels before saving. **Preview** shows how the Markdown will look.

Press Enter after each label to add another. Saving the issue includes the last label you typed, even if you haven’t pressed Enter.

Drop a Markdown or text file onto the board to turn a brief into a draft. You can edit it before saving. If you close the editor, **Resume draft** brings it back during the same workspace session.

In ChatGPT, **Plan in chat** asks for help with a draft before you create the issue. **Create & chat** saves the issue first.

## Find a blocker

Open the issue and look under **Blocked by** for unfinished prerequisites. **Blocks** shows the issues waiting on this one. Use **More issue actions → Add dependency** to connect two issues.

An open issue appears in **Blocked** while it waits. Finish its prerequisites to return it to **To do**. You can’t drag a card into Blocked.

In Graph, solid arrows run from a prerequisite to the issue that needs it. Dashed lines show parent relationships. Dotted lines show other links. Drag nodes to arrange them and use the minimap to move around. Your layout stays local to the project.

Large graphs open close enough to read the first few issues. Choose **Fit graph** to see the entire graph, or search for an issue to center its connections.

## Work with an agent

In ChatGPT, choose **Discuss blockers** to ask what needs to happen first. **Work on issue** starts a new conversation about a ready task. **Add to current chat** attaches context without sending a message.

In OpenCode, choose **Draft** on a card or graph node, or the chat icon in List, to discuss an issue. For a work request, open a ready issue and choose **Prepare chat draft**. Copy the selected text and paste it into your conversation.

Use **Notes** to record a decision in Beads. **Activity** shows progress and results the agent has reported to AgentBoard. It can include links to chats or files. A report alone doesn’t change the issue’s status.

## Review and finish

Move an issue to **In review** when it needs a check. In Beads, this keeps the issue `in_progress` and adds the `agentboard:review` label. Moving it out of review removes only that label.

Choose **Mark done** to close an issue and keep its history. You can reopen it later. **Delete issue** permanently removes the issue, its notes, links and reported activity after confirmation.

## Keyboard shortcuts

| Action | Shortcut |
| --- | --- |
| New issue | N |
| Search | / |
| Open the only search result | Enter |
| Next or previous issue with details open | J or K |
| Save a draft or note | ⌘Enter or Ctrl+Enter |
| Browse cards across lanes or rows in List | Arrow keys |
| First or last visible issue in a lane or list | Home or End |
| Move a focused card | Alt+↑ or Alt+↓ |
| Move a focused lane | Alt+← or Alt+→ |
| Move a graph node | Shift+arrow keys |
| Cancel a drag | Esc |

[Back to AgentBoard](../README.md) · [Setup](setup.md) · [ChatGPT integration](host-integration.md)
