# Original UI comparison

Reference: historical `agent-board` source, including the complete [board drag geometry](https://github.com/bernaferrari/agent-board/blob/agent-board/packages/app/src/pages/agentboard/board-dnd.ts), [board pointer lifecycle](https://github.com/bernaferrari/agent-board/blob/agent-board/packages/app/src/pages/agentboard/index.tsx) and [graph view](https://github.com/bernaferrari/agent-board/blob/agent-board/packages/app/src/pages/agentboard/graph-view.tsx). The complete historical composer, detail drawer, issue utilities, controls and index were also inspected; downloaded source snapshots are under `packages/agentboard/build/original-ui`. This is a source comparison; the original desktop app has not been rerendered here.

| Area | Original behavior | Regression | Refinement |
| --- | --- | --- | --- |
| Issue creation | Compact title, optional description, metadata, tags | Large blank floating fields and crowded actions | Labeled, contained title and description; small property controls; progressive labels; one primary split action |
| Creation actions | Create and Create & chat | Planning replaced direct creation/chat | Create issue saves once; split menu offers Create & chat and Plan in chat |
| Editing | Historical title/description display is read-only; review feedback is inline | Edit replaced the whole sheet with a centered dialog | Edit now stays inside the sheet with shared fields, saved drafts and unchanged dependency context |
| Motion and overview | Original nodes faded on hover; minimap supported spatial exploration | Abrupt dimming, monochrome overview, entry-only sheet motion | Pointer-only 120 ms fades, semantic map colors, controlled entrance/exit with reduced-motion support |
| Filters | 320px aligned menu with Clear, type icons/counts and epic progress | Irregular wrapping pills, missing Clear and type counts | Compact Base UI popover with aligned Show / Type / Epic selects, Clear, icons/counts and progress |
| Selectors | Type/priority identification | Text-only dropdowns detached from card markers | Same type icons and colored P-code markers in selected values/options |
| Details header | Issue identity and Close; title/badges below | Previous/next/Edit cluster added unfamiliar chrome | Essential Edit stays visible; labeled navigation moves into More |
| Issue data | Peer Raw tab with copying | Disclosure and JSON appended to Details | Peer Issue data tab with read-only JSON and Copy JSON |
| List | Whole article opened details with mouse and keyboard | Only the title cell was clickable | Full-row native button, 56px minimum height, independent status selector |
| Board dragging | 5px pointer activation; grabbed-card center chooses insertion; card-sized placeholders and nearest-lane geometry | Native HTML drag, cursor-based midpoints, gaps could append to the end | Controlled pointer gesture, original grab-offset geometry, measured previews/placeholders, explicit cancellation and edge scrolling |
| Graph dragging | Current world transform minus grab offset; 3px screen-axis click suppression; frame-coalesced updates | Threshold scaled with zoom; mouse focus could scroll under a grabbed node | Original screen/world calculations; stable grab anchor through scroll; pointer ownership and cancellation |
| Graph navigation | Minimap pointer state and continuous panning; grab cursor | Minimap click-only | Captured-pointer dragging, preserved grab point, keyboard navigation, blank-canvas panning |
| Graph exploration | Hover/focus traces neighbors | Only selection highlighted relationships | Temporary hover/focus highlight; no sheet opening or canvas movement |
| Direct chat | Nonclosed cards/nodes offered Chat | Handoff required opening details | Independent Chat actions where the host supports new chats |
| Prerequisites | Distinct blocker and dependency sections | Completed prerequisites were labeled Blocked by; add picker could stay hidden | Separate active/completed headings; adding always reveals Details |
| Chat feedback | Execution integrated with original host | Generic “Opened the issue” claimed an opaque outcome | Issue ID, request purpose and destination; context attachment explains the next step |
| Graph toolbar | Compact graph controls | Multiple control rows and long explanations | Single scope/zoom/fit/options row, counts collapse as space decreases |
| View options | Small controls | Wrapped sort pills and instructional paragraphs | Named Sort by select, preview toggle, Refresh and compact shortcut hints |
| Board footer | Board navigation | Numerical lane paging and unexplained time | Native horizontal scrollbar; no extra arrows, clock or help prose |
| Project opening | Host-owned local folder selection | Primary raw path form | Native macOS Open folder, drop area, secondary manual path entry |
| Workflow | Status selector, contextual discussion/completion | Move to in progress / Send to review duplicated status selection | Status owns movement; Work on issue, Discuss issue / blockers, Mark done and Reopen describe their separate purposes |

Host colors/fonts remain independent of local shadcn/Base UI controls. Creation handoff failures retain the saved issue and offer Add to current chat without duplication. Label edits preserve unrelated labels and the status-managed review label.

The pinned Extensions message API sends to an active or new chat; it does not expose unsent composer insertion. Attachments use model context without sending. Version 0.1.25 adds an explicitly agent-reported Activity tab with verified chat/artifact links, bidirectional issue context and live composer mention resources. Direct execution streams and automatic agent/model metadata remain unavailable in the pinned SDK. Native folder chooser interaction and actual desktop composer geometry require native host verification. See [host integration](host-integration.md) for the supported boundary and evidence.

Graph layout coordinates remain nonnegative under the plugin Position API. The original transform canvas allowed negative coordinates; no snapping or edge auto-pan was present in the historical graph handler. Board edge scrolling and cancellation cleanup are deliberate robustness improvements rather than claims of exact historical parity.

## Search and drawer comparison — 0.1.23

The full historical [search field](https://github.com/bernaferrari/agent-board/blob/agent-board/packages/app/src/pages/agentboard/search-field.tsx) uses `w-72 max-w-full` (18rem/288px); the converted search grew without a limit. Desktop search restores that cap and the adjacent tools remain grouped at the right. Narrow panels continue to flex. The historical [drawer](https://github.com/bernaferrari/agent-board/blob/agent-board/packages/app/src/pages/agentboard/detail-drawer.tsx) uses a border and background without modal elevation. The converted drawer inherited a centered dialog shadow and reserved an extra 16px gutter. Both are removed, retaining the divider, controlled transitions, selection continuity and host-composer clearance.

The historical [WorkFilterMenu](https://github.com/bernaferrari/agent-board/blob/agent-board/packages/app/src/pages/agentboard/agentboard-controls.tsx) has a Filters/Clear header, type icons/counts and truncated epic labels with completion totals. Those details return in three aligned controls, preserving the added workflow filter and removable chips. Multiple filters can be chosen without reopening the parent popup.

Declined host confirmation is a distinct `cancelled` handoff outcome; accepted requests are `sent`, while connection closure and genuine delivery failures still reject. Every caller guards its success side effects: cancellation leaves planning text and setup state intact, and Create & chat retains the created issue without claiming a message was sent.


## Full feature audit — 0.1.24

The additional pass compared behavior and data, beyond surface styling.

| Area | Missing behavior found | Restoration |
| --- | --- | --- |
| List content | Labels, dependency counts and direct Chat were absent | Compact list label chips, unique unfinished prerequisite counts in Board/List, independent list Chat target, and shared saved lane order |
| Search | Status was absent from indexed text; `/` could not reach search with the desktop sheet open or select the current query | Raw and human-readable statuses are searchable; `/` focuses and selects the query from read-only desktop content while true overlays and inputs retain their keys |
| Selection navigation | A related or next issue could remain outside the page cap or viewport | Selected matching cards extend the render cap in Board/List/Graph; List gently reveals only obscured rows |
| Labels | Known project-label suggestions and hashtag normalization were missing | Base UI Combobox suggestions, keyboard/custom entry, reserved-label preservation |
| Creation | Empty draft could not ask for suggestions; long titles scrolled sideways | Suggest work asks a new chat to inspect the project and board before proposing issues; title field wraps and autosizes inside the current labeled editor |
| Complete data | Issue data presented the compact board projection as though it were the complete record | Full `bd show` record loads only when Issue data is selected, with loading, retry, guarded navigation and matching JSON copying |
| Dependency cards | ID, priority and description preview were absent | Related rows restore identity, P marker, status and a short summary |
| Dates | Unix seconds and numeric strings were not handled consistently; absent dates produced placeholder rows | Seconds/milliseconds/numeric strings/ISO normalize; unavailable dates are omitted |
| Epic hierarchy | Explicit legacy parent/child fields were lost before compact projection | Server normalizes explicit aliases into deduplicated parent-child links |
| Graph Fit | Empty space from origin controlled zoom and centering | Occupied node bounds determine Fit; far-away saved nodes center at a useful scale, inside the larger region above/beside the host composer |
| Graph navigation | Plain wheel and toolbar zoom did not preserve the focal point; Arrange did not fit | Pointer-centered wheel zoom, viewport-centered toolbar zoom, initial/Arrange Fit; selection, hover and polling do not reset the camera |
| Graph links | Long/reversed dependencies could cross cards or attach to the wrong side | Geometry-based side attachments and obstacle-aware routes; selected/critical links regain salience |
| Graph scope/legend | Critical scope and status counts were omitted | Unfinished is restored as the default; All, Connected and Critical remain in the same selector, with counts inside graph options |

Intentional differences remain. The accepted labeled dialog, Base UI controls and host colors/fonts are retained. Cmd+Enter creates without sending; Create & chat remains explicit. Navigating issues preserves the selected drawer tab. Epic scope includes its parent as useful context. Generic `dependents` is not treated as parentage because it may describe blocking work. Nonnegative saved coordinates follow the plugin Position API. Shift+wheel panning supplements original ordinary-wheel zoom.

Reported Activity and verified chat/artifact links are available from 0.1.25. Direct execution streams, model/session metadata and run cancellation are still unavailable without documented host APIs (tracked separately). Native folder chooser, desktop conversation creation and composer geometry require host verification. This source audit is not a pixel comparison against a rerendered original, and does not claim feature parity for those host-owned areas.

Final Fit verification also excludes the fixed minimap, so centering a tall connected graph beside the composer cannot hide its lower cards beneath the map. The camera chooses a clear region suited to the graph’s shape; issue positions are unchanged.

## Sidebar and scroll spacing — 0.1.26

Compared the complete preserved historical `detail-drawer.tsx`, `issue-utils.ts`, `board-column.tsx`, `board-card.tsx` and their index handlers. The original drawer had no delete callback or action. Its Cancel stopped an actual queued/running OpenCode run. **More issue actions → Delete issue…** is a requested addition, not restored parity. A Base UI AlertDialog identifies the issue/project, warns about permanent deletion and linked relationships, and initially focuses Cancel. Only explicit confirmation calls the app-only destructive tool; Beads deletes exactly one issue without cascading. Local positions, order entries and reported activity are removed for that issue. Unrelated issues and their records remain.

| Source behavior | Gap in the conversion | Correction |
| --- | --- | --- |
| Column header: 12px top /4px bottom, 20px title, 8px stack inset | Inherited h2 margins inflated the header to approximately62px; stack inset was2px | Reset margins, restore the original36px header plus8px stack inset; retain existing card padding/8px gaps and larger coarse-pointer target |
| Original ScrollView thumb overlaid the scroll area | Classic native scrollbars reserved space only on the right | Thin native scrollbar with stable both-edge gutters; actual fixture card gaps measured13px left and13px right |
| Drawer ID/Close first, title18px beneath; horizontal20px/vertical16px padding | Generic modal title-first layout plus a second action row and visible property labels added chrome | ID/actions/Close first,18px title below, original header padding; named editable property controls remain compact with associated labels and44px coarse targets |
| Tabs outside scrolling body; body padding16px | Sticky tabs sat inside the scroll gutter and their divider stopped short of the sheet edge | Fixed peer tabs above the scrolling body, full-width divider, symmetric body gutters and16px padding |
| Description label and dates near description | Label was accessible-only; dates came after all relationships | Small visible Description label, Created/Updated directly after content; all original raw timestamp aliases restored |

Current Copy issue ID, inline Edit, Notes, editable type/priority and dependency changes are useful additions absent from the original. Original Raw/Copy is covered by complete Issue data/Copy JSON. Original Open Session, Cancel Run, review-run feedback presets and live model metadata require actual host execution data; an acknowledged chat handoff does not provide it. These controls are not fabricated from agent reports. Status/Mark done remain explicit Beads actions.

Verification:101 tests/602 assertions, package typecheck/build/package, installed17-tool stdio smoke and six source/installed hashes pass. Real Beads deletion tests cover required confirmation, unknown projects/issues, CLI injection, link cleanup, retained dependents/status/labels, local cleanup and retry failure. Browser checks cover named confirmation, Cancel initial focus, Cancel/Escape without losing the underlying sheet, fixed tabs, both themes/host theme, and320px no overflow. No user issue was deleted during UI verification. Screenshots: `releases/ui-0.1.26-sidebar.png`, `releases/ui-0.1.26-delete.png`.

## Sidebar motion — 0.1.27

Source: historical `agent-board` drawer and drawer-state files, preserved in `packages/agentboard/build/original-ui`. The original used 240ms `cubic-bezier(0.22,1,0.36,1)` for both opacity and transform, 32px horizontal travel, and an equally timed width reservation. It retained the last card until the close completed and reversed interrupted exits. This comparison is grounded in source; the historical app was not rerendered.

| Before | After |
| --- | --- |
| 180ms transform / separate opacity easing; 140ms exit; 24px travel | Original 240ms curve for both properties and directions; 32px travel |
| Root mounted already open, so Base UI skipped the entrance | Initial sheet opens on the next animation frame; switching issues keeps the same mounted Root |
| Board reservation changed immediately and toolbar width compensated with a fixed offset | Reservation eases over the original 240ms curve; toolbar stays at the host's full content width |
| Sheet owned local close state; selecting a card during exit could leave the new selection closing | Parent controls desired visibility and retains the displayed card; stale close completion cannot clear a reopened sheet |
| Narrow backdrop also inherited a separate fade-in keyframe | Backdrop uses the same transition, with no conflicting keyframe |

Layout animation is deliberately scoped to desktop board padding to reproduce the original width reservation in the current fixed-position host layout. Sheet motion uses transform/opacity. Reduced-motion CSS disables sheet, backdrop and reservation transitions. Composer safe areas remain respected.

Browser verification used the real Beads fixture through the pinned AppBridge: normal 240ms computed timing, Close and Escape removal, stable dialog ID/tab while changing cards, and composer clearance (sheet ends at iframe y552; host composer begins at page y600). A preview-only `motionProbe` flag stretches durations tenfold to make intermediate frames and interrupted exits observable through UI automation; it is absent from the packaged UI. Samples showed entrance opacity0.342/translate21px, exit opacity0.608/translate12.53px, same-issue reopen reversing to opacity0.831, and settled reopened opacity1. Switching cards retained dialog ID and Notes tab, opacity1 and no starting style. Toolbar bounds stayed x16–1264 during the resize. At520px the modal had519px client/scroll width and matching backdrop entry/exit, without a fade keyframe. Viewport override reset and temporary probe closed.

101 tests/602 assertions pass; package typecheck/build/package and installed17-tool stdio smoke pass. Six installed/source artifact hashes match version0.1.27. Screenshot: `releases/ui-0.1.27-sidebar-motion.png`. The native desktop resource was not rerendered during this check.

## Second sidebar comparison — 0.1.28

Compared the original drawer, drawer state and `selectCard` implementation again, including layout, focus, tabs, data and run actions.

| Original |0.1.27 difference|0.1.28 result|
|---|---|---|
| Desktop aside leaves focus on the board | Base UI moved focus to Edit on entrance | Nonmodal desktop opening preserves focus; closing from inside returns to the latest selected card, while search/outside focus stays put |
| Status dot precedes issue ID | Identity row was entirely monochrome |8px status dot reuses existing semantic status colors; no new palette |
| Heading and badges form one group; divider below tabs | Header and summary inherited two additional dividers | Redundant borders removed; one separator beneath tabs |
| Closing wrapper has aria-hidden immediately | Pointer events blocked, but closing controls could still receive keyboard focus | Closing popup is inert throughout exit; reversing an exit removes inert immediately |

Timing, distance and interruption remain as documented for0.1.27. Host adaptation still differs in composition: original uses a clipped, shrinking flex wrapper; this app uses a fixed panel and desktop padding reservation on the same240ms curve, with the toolbar kept full width. Medium host panels use360px and narrow screens use a modal, respecting composer/safe areas. These are adaptations, not literal pixel parity. Original `selectCard` resets to Details; this version deliberately retains the current tab while switching an already-open sheet, as requested earlier. Close/reopen still starts on Details.

Description, timestamps, close reason, prerequisites, dependents and raw issue data are present. Inline editing, dependency editing, Notes, Activity, current-chat context and Delete extend the original. Original latest-run, Cancel, Request Changes, Open Session and Refresh Artifacts actions depended on OpenCode-owned execution/session data; the pinned host has no equivalent live run API. Activity displays durable agent-reported records, not invented runtime state. This is covered by existing issue agentboard-6v9. No OpenCode runtime imports or Radix were introduced.

Browser-host verification: first/second card focus remains on the clicked card, Close returns to the second card, Escape from search preserves `issue-search`; first header has16px20px padding/18px title; header and summary borders0px, tabs1px. Blocked dot light rgb186,38,35; dark rgb250,66,62. Test-only slow motion confirms inert during a visible exit (opacity0.63), and removed on reversal. The DOM snapshot helper includes inert descendants, so it is not claimed as an accessibility-tree exclusion proof. Fresh520px modal autofocuses Edit and has519px client/scroll width. Viewport reset; probe closed. Normal screenshot: `releases/ui-0.1.28-sidebar.png`. Native desktop resource not rerendered.

101tests/602assertions pass. Typecheck/build/package, installed17-tool stdio smoke and six installed/source hashes pass. Installed version0.1.28.
