# ChatGPT host integration — 0.1.25

AgentBoard uses the pinned MCP Apps 1.7.5 and OpenAI Extensions 0.1.0 APIs. The [official Extensions guide](https://developers.openai.com/plugins/build/extensions) describes entrypoints, shared model context and composer mentions. The installed SDK exposes no conversation-history reader, model execution stream or automatic session-completion callback. Beads still owns issue status; the host owns conversations and execution.

## Issue selection and mentions

Selecting an issue publishes compact context for the next user message. It does not request implementation, send a message or change status. Structured context uses `{agentboard: {projectID, issueID}}`; a project-only pointer clears the selected issue. Hosts advertising only text or only structured context receive only that format. Hosts without context support disable attachment. Explicit Add to current chat attaches the fresh discussion prompt without sending it.

Extensions context and deep links can open the matching issue sheet. Own in-flight and acknowledged context echoes are suppressed, including out-of-order responses. Incoming navigation waits while a draft or setup screen is active. `board_open` accepts optional `issueID` with a connected `projectID`, validates both server-side and returns `selectedIssueID`.

Composer `search_mentions` searches IDs and titles in the connected project, returning up to 20 matches. Each reference is `agentboard://projects/<projectID>/issues/<issueID>`. Reading that resource reloads current Beads data and a discussion prompt. Its preview targets `board_open` with both IDs. Unknown projects or unavailable trackers report errors rather than an empty successful board.

## Reported activity

`issue_activity_record` is model-only. It validates the existing project and issue, then appends a durable plugin SQLite record. Kinds are started, progress, blocked, review, completed and failed. Reports contain a summary, optional chat link and optional artifact links. A stable caller `eventID` makes retries idempotent; conflicting retries are rejected. Server-generated IDs and timestamps persist across reopening. Reports never modify Beads status, labels, descriptions or notes.

`issue_activity_read` is read-only. The Activity tab shows the latest 100 records and discloses when older records exist; it never deletes them. Reads are keyed by project and issue, cancelled on navigation and refreshed only while visible/focused. Loading, empty, retry and refresh states remain distinct.

The source is explicitly **agent-reported**. The agent must verify chat identity through host tools and include only artifacts actually produced or verified. Unknown chat/model metadata is omitted. URL validation checks format, not authenticity: chat links allow exact HTTPS ChatGPT conversation URLs or `codex://threads/<id>`; artifacts allow HTTPS or absolute local paths. Local artifacts open through the advertised Extensions files API; unsupported hosts show an error. External links use the host open-link API. Completion reports do not close an issue automatically.

## Verification and limits

100 tests / 583 assertions, package typecheck, build, portable package validation and installed 16-tool stdio smoke pass. Six source/installed files match for 0.1.25. Real Beads integration tests cover resource resolution, precise issue opening, report persistence and unchanged issue data.

Browser-host verification covered incoming context opening the exact issue, context navigation deferred during editing, Activity records and empty-state isolation on issue changes, a text-only host attachment acknowledged without sending, and disabled attachment on hosts without context support. The preview captures requests through the official AppBridge; it does not create actual conversations. A fixture report links the current chat whose ID/title were verified with the host read-thread tool and an existing screenshot artifact.

Native plugin installation and board tool invocation succeeded. Native rendering, actual new-chat creation and composer geometry could not be inspected: the computer-use tool rejects control of the Codex app, and the opened board was not available as an expanded MCP Apps tab. Those checks remain tracked separately. Direct runtime/model telemetry remains unsupported by the pinned SDK; reported activity does not claim parity with the original OpenCode execution stream.
