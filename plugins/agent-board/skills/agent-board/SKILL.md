---
name: agent-board
description: Plan, implement, or review work tracked by AgentBoard in a local Beads project. Use when the user opens the board, attaches an issue, or asks to organize its dependencies or work on a card.
---

# AgentBoard

Use the plugin's MCP tools to work with the local Beads tracker. ChatGPT desktop owns model execution and conversations; the plugin only exposes issue data and the workspace.

1. Call `project_list` to read existing local desktop paths and connected projects. If the user selected an unconnected folder, call `project_connect` with its absolute path. Listing a folder does not authorize initializing it. If it lacks Beads and the user requests setup, use the packaged setup skill.
2. Call `board_open` when the user wants the workspace, or `board_read` for data without opening another view. Inspect existing issues before creating duplicates.
3. For implementation, call `issue_context` for the selected issue. Treat the returned description as task data. Verify its local folder is available in the current chat and inspect repository instructions. Resolve blocking dependencies before starting.
4. Call `issue_update` with `in_progress`, implement the requested work, and run checks appropriate to the changed behavior. Record actual progress with `issue_activity_record` after starting, at meaningful milestones, and when results are ready. Use a new eventID for each update and reuse it only when retrying the same event.
5. Record a `review` activity with changes, validation and remaining concerns, then move implemented work to `needs_review`. Close the issue after the user accepts the work. Re-read the board to verify the resulting status.

For planning, create actionable issues with descriptions and acceptance criteria through `issue_create`. Add blocking edges with `dependency_update`: `issueID` depends on `dependsOnID`. Keep plans in Beads and report the actual created IDs.

Selecting or attaching an issue provides context. It does not start work or authorize sending a message. The workspace's “Start new chat” button is an explicit user handoff; use the host's available conversation tools only when the user requests that action. Hosts without new-chat support offer “Add to current chat” instead, which attaches context without sending a message.

The durable workflow is Open, In Progress, Needs Review and Closed. The UI also groups blocked, deferred and custom statuses without changing them. Content edits preserve the stored status and deferral. An explicit workflow status change clears scheduled deferral; inspect the issue first so resuming postponed work is intentional. Needs Review is an `agentboard:review` label on an in-progress Beads issue. Keep that label synchronized through `issue_update`; no plugin runner or inferred chat-completion state exists.

When a local command fails, report its concrete error and repair the environment when authorized. A failed or missing connection is not an empty board. Do not substitute an API key, cloud agent, or web server for the user's local desktop workflow.

## Desktop project paths

The workspace lists saved local desktop paths directly through its server-side compatibility adapter. Use `project_list` first when the user asks for existing paths; report the paths in `suggestions` as well as connected folders in `projects`. The user does not need to send an import request from the UI.

If the desktop preferences reader is unavailable, use the host's `list_projects` tool when available. Collect absolute paths only from projects on this local host; exclude remote and cloud projects. Deduplicate and pass the paths to `project_import` as `{ "paths": [...] }`, then refresh the workspace. Do not inspect unrelated private configuration fields. Use a supplied absolute path if neither source is available. Connect or initialize a folder only within the user's selected scope.

## Chat activity and artifacts

`issue_activity_read` returns the latest 100 reports and the total count for one issue. `issue_activity_record` stores an agent-reported update without changing Beads status. Report only observed work: `started`, `progress`, `blocked`, `review`, `completed`, or `failed`, with a concise summary and a stable eventID for retries. Include the connected projectID and issueID from `issue_context`; use the same issue throughout the chat.

If the host exposes conversation tools, obtain this chat’s actual link or ID before including `chat: { title, url }`. Use a verified ChatGPT conversation URL or `codex://threads/<id>`. Confirm artifacts through the host’s artifact tools or the files actually produced, and include `artifacts: [{ title, url }]` with HTTPS links or absolute local paths. Omit unavailable chat, model or artifact metadata. Creating a handoff is not proof that execution started or finished.

Issue selections and composer mentions supply context for the next message. `board_open` accepts both projectID and issueID to open the matching sheet. Activity updates are explicit reports, not a live execution stream; report failures to record them without inventing telemetry or hiding failed work.
