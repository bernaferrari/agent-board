# Issue badge color refinement

The preserved original `BoardCardContent` source used small rounded type capsules with `issueTypeMeta(...).tone`, and a separate rectangular P-code badge with `priorityClass(...)`. The preserved graph-node source also showed explicit type and priority metadata. The exact historical `issue-utils` and `ui-tokens` hue declarations were not available in those excerpts, so these colors restore their intent rather than claim exact color parity.

The rewrite had removed type color and reduced P1 to the main text color, with P2–P4 sharing muted text. Color now distinguishes the metadata without coloring the whole card. Literal type labels, icons and P-codes remain visible in Board, List and Graph; color carries no information by itself.

## Declaration audit: `packages/agentboard/src/ui/issue-badges.css`

This new file uses the existing CSS custom-property theme mechanism. `:root[data-theme="dark"]` follows the same host theme attribute as the desktop fallback. Each hue stays fixed across its light/dark ramp; lightness changes create sufficient text contrast and chroma stays inside sRGB.

Every added palette declaration previously had no value:

| Selector | Declaration | Previous | Replacement | Reason |
| --- | --- | --- | --- | --- |
| `:root` | `--issue-red` | Not declared | `oklch(0.48 0.14 25)` | Red text with a sufficient light-surface L gap |
| `:root` | `--issue-amber` | Not declared | `oklch(0.48 0.09 55)` | Distinct amber priority cue within sRGB |
| `:root` | `--issue-gold` | Not declared | `oklch(0.48 0.09 85)` | Distinct gold priority cue with readable text |
| `:root` | `--issue-blue` | Not declared | `oklch(0.48 0.12 255)` | Blue task/priority cue; L lowered from the proposed 0.5 to improve the host-secondary contrast margin |
| `:root` | `--issue-purple` | Not declared | `oklch(0.48 0.13 300)` | Epic cue; same lightness adjustment preserves its hue |
| `:root` | `--issue-teal` | Not declared | `oklch(0.48 0.075 185)` | Decision cue within sRGB |
| `:root` | `--issue-slate` | Not declared | `oklch(0.48 0.025 255)` | Quiet explicit chore/backlog cue |
| `:root` | `--issue-green` | Not declared | `oklch(0.48 0.095 145)` | Feature cue with readable text |
| `:root[data-theme="dark"]` | `--issue-red` | Not declared | `oklch(0.78 0.115 25)` | Remapped L gap on dark surfaces; same hue |
| `:root[data-theme="dark"]` | `--issue-amber` | Not declared | `oklch(0.8 0.1 55)` | Remapped L gap on dark surfaces; same hue |
| `:root[data-theme="dark"]` | `--issue-gold` | Not declared | `oklch(0.8 0.1 85)` | Remapped L gap on dark surfaces; same hue |
| `:root[data-theme="dark"]` | `--issue-blue` | Not declared | `oklch(0.8 0.1 255)` | Remapped L gap; reduced chroma keeps sRGB gamut |
| `:root[data-theme="dark"]` | `--issue-purple` | Not declared | `oklch(0.8 0.1 300)` | Remapped L gap; reduced chroma keeps sRGB gamut |
| `:root[data-theme="dark"]` | `--issue-teal` | Not declared | `oklch(0.8 0.065 185)` | Remapped L gap; same hue |
| `:root[data-theme="dark"]` | `--issue-slate` | Not declared | `oklch(0.78 0.025 255)` | Quiet cue with sufficient dark-surface contrast |
| `:root[data-theme="dark"]` | `--issue-green` | Not declared | `oklch(0.8 0.08 145)` | Remapped L gap; same hue |

Every `--issue-badge-tone` assignment is new. The selector-specific assignments replace these previous effective foregrounds:

| Selector, under `.issue-badges` | Previous foreground | New `--issue-badge-tone` | Reason |
| --- | --- | --- | --- |
| `.priority-0` | `var(--color-text-danger-soft)` | `var(--issue-red)` | Predictable contrast in both themes |
| `.type-bug` | `var(--board-muted)` | `var(--issue-red)` | Restore bug identity |
| `.priority-1` | `var(--board-text)` | `var(--issue-amber)` | Restore priority differentiation |
| `.priority-2` | `var(--board-muted)` | `var(--issue-gold)` | Restore priority differentiation |
| `.priority-3` | `var(--board-muted)` | `var(--issue-blue)` | Restore priority differentiation |
| `.type-task` | `var(--board-muted)` | `var(--issue-blue)` | Restore task identity |
| `.priority-4` | `var(--board-muted)` | `var(--issue-slate)` | Quiet explicit backlog cue |
| `.type-chore` | `var(--board-muted)` | `var(--issue-slate)` | Quiet chore identity |
| `.type-epic` | `var(--board-muted)` | `var(--issue-purple)` | Restore epic identity |
| `.type-feature` | `var(--board-muted)` | `var(--issue-green)` | Restore feature identity |
| `.type-decision` | `var(--board-muted)` | `var(--issue-teal)` | Restore decision identity |

The remaining declarations are audited below. The shared selectors are `.issue-badges .type-badge[class*="type-"]` and `.issue-badges .priority-badge[class*="priority-"]`; their specificity prevents the earlier P1 rule from muting the new colors.

| Selector | Declaration | Previous | Replacement | Reason |
| --- | --- | --- | --- | --- |
| Shared selectors | `color` | Muted type/P2–P4; main-text P1; danger P0 | `var(--issue-badge-tone, var(--issue-slate))` | Shared readable semantic foreground with a quiet unknown-type fallback |
| Shared selectors | `background` | `transparent` | `color-mix(in oklch, var(--issue-badge-tone, var(--issue-slate)) 8%, var(--board-bg))` | Quiet hue cue tied to the actual host surface |
| Shared selectors | `border` | Type: none; priority: `1px solid var(--board-line)` | `1px solid color-mix(in oklch, var(--issue-badge-tone, var(--issue-slate)) 24%, var(--board-bg))` | Restore capsule/rectangle separation without heavy chrome |
| Shared selectors | `min-height` | Unset | `20px` | Stable compact badge height |
| Shared selectors | `padding` | Type: `0`; priority: `1px 4px` | `1px 6px` | Balanced compact inset |
| Shared selectors | `line-height` | Inherited | `16px` | Stable badge alignment |
| `.issue-badges .type-badge` | `border-radius` | `0` | `999px` | Restore the original type-capsule silhouette |
| `.issue-badges .priority-badge` | `border-radius` | `4px` | `5px` | Preserve a separate rectangular priority silhouette |
| `.issue-badges .priority-badge` | `font-family` | Inherited | `var(--font-mono)` | Stable P-code widths using the host/fallback mono token |
| `.issue-badges .type-badge svg` | `flex` | Initial `0 1 auto` | `0 0 auto` | Keep the identifying icon from shrinking |
| `.issue-badges .type-badge svg` | `color` | Inherited | `currentColor` | Explicitly share the type's readable semantic foreground |

`issue-badges.tsx` only adds the CSS import. No palette declaration in `theme.css` changed; host colors and fonts retain priority at their existing bridge boundary.

## Contrast and gamut verification

Read-only numerical verification converts the declared OKLCH values to linear sRGB, reproduces the 8% OKLCH surface mix using shortest-path hue interpolation, and computes WCAG 2 contrast from relative luminance. The 24% decorative border mix is checked for gamut as well. Tested light surfaces are white, `#f9f9f9`, and preview host `#faf8f4` / `#eeeae2`; dark surfaces are `#181818`, `#212121`, `#303030`, and preview host `#211e27` / `#302b38`.

All 16 text ramps and their tint/border mixtures remain inside sRGB. Every foreground/tinted-background pair exceeds 4.5:1. The table gives the lowest measured ratio across those surfaces for each hue; the conservative light minimum includes the host's secondary surface, although badges normally mix against `--board-bg`.

| Hue | Light minimum | Dark minimum |
| --- | --- | --- |
| Red | 5.23:1 | 5.48:1 |
| Amber | 5.02:1 | 5.95:1 |
| Gold | 4.90:1 | 6.06:1 |
| Blue | 4.90:1 | 6.10:1 |
| Purple | 5.15:1 | 5.92:1 |
| Teal | 4.68:1 | 6.24:1 |
| Slate | 4.87:1 | 5.73:1 |
| Green | 4.67:1 | 6.25:1 |

Package `bun typecheck` passes. Browser verification of placement and host-theme switching is part of the integrated release check.

## Follow-up graph interaction declarations: `packages/agentboard/src/ui/graph-polish.css`

The graph workflow pass introduces no new hue values. These declarations reuse the existing host-backed semantic tokens; this lists every added color/visibility declaration in that pass.

| Selector | Declaration | Previous | Replacement | Reason |
| --- | --- | --- | --- | --- |
| `.graph-node-group .graph-node.is-focused` | `border-color` | `var(--board-line)` except selected/hovered nodes | `var(--board-text)` | Give temporary hover/keyboard focus a clear outline without moving the graph |
| `.graph-node-group .graph-node-chat` | `background` | No sibling control; ghost buttons normally transparent | `var(--board-bg)` | Keep the independent Chat action legible above its node's main open button |
| `.graph-empty p` | `color` | No local graph empty-state prose; text would inherit | `var(--board-muted)` | Separate short explanatory copy from the empty-state title and Show all action |
| `.graph-node-group:has(.graph-dim) .graph-node-chat` | `opacity` | No sibling control; otherwise `1` | `0.35` | Match the graph's existing dimming of unrelated nodes; hover/keyboard focus restores the active group |

Node-group keys remain the issue ID, so exploring or dragging does not remount nodes. This pass does not change the verified badge palette or its undimmed contrast ratios. Graph selection dimming is an existing visualization treatment; keyboard/pointer exploration makes the corresponding node and Chat action fully visible.

## Minimap colors and hover feedback: `packages/agentboard/src/ui/graph-polish.css`

The preserved original graph-node source included a 150ms opacity transition, a reduced-motion override and relationship dimming. The historical minimap pointer/navigation excerpts were preserved, but its exact node-fill declarations were not. This pass restores the user's referenced status-color intent using existing semantic ramps, without claiming exact historical hue parity or adding new palette values.

Every added/changed color and opacity declaration in this pass is listed below:

| Selector | Declaration | Previous | Replacement | Reason |
| --- | --- | --- | --- | --- |
| `.graph-view .graph-minimap .map-node` | `fill` | `var(--board-muted)` | `var(--map-node-color, var(--board-muted))` | Status colors now survive the minimap projection; To do remains neutral |
| `.graph-view .graph-minimap .map-node` | `opacity` | `0.6` | `1` | Small status shapes remain readable and preserve their established hue |
| `.graph-view .graph-minimap .map-node` | `stroke` | No explicit stroke | `transparent` | Reserve a stable outline property without changing geometry |
| `.graph-view .graph-minimap .map-node.graph-dim` | `opacity` | Effectively `0.6`; the old map-node rule outranked `.graph-dim` | `0.35` | Match the graph's existing relationship highlighting with sufficient selector specificity |
| `.graph-view .graph-minimap .map-node.map-selected` | `stroke` | No explicit selected outline; selected fill became `var(--board-text)` | `var(--board-text)` | Selected nodes keep their status fill and use a clear outline instead |
| `.graph-view .graph-minimap .map-node.map-selected` | `opacity` | `1` | `1` with sufficient selector specificity | Keep the selected map location clear even while hovering an unrelated issue |
| `.graph-minimap .map-in_progress`, `.graph-status-legend .map-in_progress` | `--map-node-color` | Not declared; neutral fill | `var(--issue-blue)` | Restore the In progress cue using the existing verified blue ramp |
| `.graph-minimap .map-needs_review`, `.graph-status-legend .map-needs_review` | `--map-node-color` | Not declared; neutral fill | `var(--issue-amber)` | Restore the In review cue using the existing verified amber ramp |
| `.graph-minimap .map-closed`, `.graph-status-legend .map-closed` | `--map-node-color` | Not declared; neutral fill | `var(--issue-green)` | Restore the Done cue using the existing verified green ramp |
| `.graph-minimap .map-blocked`, `.graph-status-legend .map-blocked` | `--map-node-color` | Not declared; neutral fill | `var(--issue-red)` | Restore the Blocked cue using the existing verified red ramp |
| `.graph-minimap .map-deferred`, `.graph-status-legend .map-deferred` | `--map-node-color` | Not declared; neutral fill | `var(--issue-slate)` | Preserve a quiet Deferred cue using the existing verified slate ramp |
| `.graph-status-legend .map-status` | `background` | No overview status legend | `var(--map-node-color, var(--board-muted))` | Label the same colors inside Graph options; node labels continue to carry explicit status text |

The viewport outline and soft viewport fill stay unchanged. Selected node outlines use a 1.5px non-scaling SVG stroke, so zoom and the smaller narrow-screen minimap do not erase the selection. No whole-card background, font or host theme declaration changes.

Hover feedback uses CSS opacity transitions only; node positions, transforms, size and scroll offsets are unaffected. The graph records whether the current highlight came from a fine pointer or keyboard focus. Keyboard focus and reduced-motion users receive immediate feedback, including transitions out of the previous state.

| Before | After |
| --- | --- |
| Unrelated nodes, edges, minimap shapes and Chat actions switched opacity abruptly | On real hover/fine-pointer input: `opacity 120ms cubic-bezier(0.25, 0.46, 0.45, 0.94)` |
| Pointer hover accepted any non-touch pointer without checking hover capability | Pointer exploration also requires `(hover: hover) and (pointer: fine)` |
| No input-specific transition gate | Default/keyboard mode uses `transition: none` for nodes, edges, map shapes and Chat actions |
| No reduced-motion path needed for the previously immediate dimming | `prefers-reduced-motion: reduce` explicitly restores `transition: none` on every animated target |

The minimap reuses the existing sRGB-verified ramps. Fully visible status shapes contrast at least as strongly as those ramps against the tested host/fallback surfaces; relationship dimming remains the existing visualization treatment. Package typecheck and the existing graph regression tests remain the implementation checks; integrated browser checks verify the actual pointer fade, immediate keyboard/reduced-motion response, status fills and stable geometry.


## Filter popover surface declarations

The previous filter used a bare Base UI `Popover.Popup` with layout-only inner rules. Neither element had a background, border or shadow, so the board showed through it. The filter now uses a local shadcn-style Base UI `PopoverContent`, consistent with the existing local Select: an opaque semantic surface owns its padding, border, radius, shadow and clipping. The positioner still uses host safe-area and composer collision padding.

Every added color-bearing declaration is listed below. No host palette or font declaration changes. The `--popover` token resolves to the existing opaque elevated host surface, with `--board-bg` as fallback; light and dark defaults remain white and `#303030`.

| Selector | Declaration | Previous | Replacement | Reason |
| --- | --- | --- | --- | --- |
| `[data-slot="popover-content"]` | `background-color` (`bg-popover`) | Transparent bare popup | `var(--popover)` | Opaque host-backed popup surface makes every filter readable above the board |
| `[data-slot="popover-content"]` | `color` (`text-popover-foreground`) | Inherited board text | `var(--popover-foreground)` | Share the local Select's semantic text token |
| `[data-slot="popover-content"]` | `border-color` (`border-border`) | No border | `var(--border)` | Delineate the floating surface with the existing host-backed border |
| `[data-slot="popover-content"]` | `box-shadow` (`shadow-md`) | No shadow | Existing Tailwind medium shadow utility | Match the local Select's restrained floating elevation |
| `.issue-filter-content h2` | `color` | `var(--board-muted)` | `var(--muted-foreground)` | Reuse the equivalent shadcn semantic token for group labels |
| `.issue-filter-option` | `color` | `var(--board-text)` | `var(--popover-foreground)` | Readable default option text on the popup's semantic surface |
| `.issue-filter-option` | `background` | `transparent` | `transparent` | Preserve flat default options within the opaque container |
| `.issue-filter-option` | `border` | No border | `1px solid transparent` | Reserve selected-border space without shifting option geometry |
| `.issue-filter-option:hover` | `background` | `var(--board-hover)` | `var(--muted)` | Match the subdued local shadcn option hover treatment |
| `.issue-filter-option[aria-pressed="true"]` | `background` | `var(--board-surface)` | `var(--muted)` | Equivalent host-secondary token keeps selection quiet and legible |
| `.issue-filter-option[aria-pressed="true"]` | `border-color` | Inset shadow using `var(--board-line)` | `var(--border)` | Explicit selected boundary without layout shift |
| `.issue-filter-count` | `color` | `var(--board-muted)` | `var(--muted-foreground)` | Equivalent semantic muted token for counts and epic completion |

Old `.flat-filters` rules no longer affect this component. Filter choices, counted workflow scope, epic progress, active chips and close-on-selection behavior remain intact. Coarse-pointer options gain a 44px minimum height; reduced-motion disables the small color transitions.

## Inline editor and sheet lifecycle

No semantic hue or host font changes accompany inline editing. Shared selector markers inherit the already audited type and priority declarations.

| File / selector | Declaration | Previous | Replacement | Reason |
| --- | --- | --- | --- | --- |
| `issue-details-polish.css`: inline property triggers | `border` | Compact trigger used a transparent border | `1px solid var(--board-line)` | Give the form controls a contained boundary |
| Same | `background` | Compact trigger transparent | `var(--board-bg)` | Match the host-backed form surface |
| Same: disabled sheet tabs | `color` | Inherited | `var(--board-muted)` | Distinguish unavailable navigation during editing |
| Same | `opacity` | Inherited disabled state | `0.55` | Pair disabled appearance with native disabled semantics |
| `style.css`: sheet/overlay ending style | `opacity` | No closing state; parent unmounted immediately | `0` | Animate the same surface out before releasing its lifecycle |

The removed unused global filter rules previously referenced transparent, `--board-text`, `--board-muted`, `--board-hover`, `--board-surface` and `--board-line`; their replacement surface and interaction declarations are listed in the filter audit above. No active non-filter touch target was removed.

| Sheet motion before | Sheet motion after |
| --- | --- |
| Entrance keyframe only; immediate unmount on close | Base UI starting/ending styles: entrance 180 ms, exit 140 ms; parent cleanup follows close completion |
| Selection changes could restart an entrance when remounted | Same sheet remains mounted across issue selection and inline editing |
| Generic near-zero motion duration | Explicit sheet/overlay transition `none` under reduced motion |

## Original drag geometry restoration (0.1.22)

No issue hues or host theme tokens change. Drag feedback reuses the board palette.

| File / selector | Declaration | Previous | Replacement | Reason |
| --- | --- | --- | --- | --- |
| `board-dnd.css`: drop placeholders | `border` | Thin insertion line using `--board-text` | `1px dashed var(--board-muted)` | Full measured slot restores spatial feedback without competing with issue colors |
| Same | `background` | No filled slot | `var(--board-hover)` | Existing host-backed subdued fill distinguishes the destination |
| `board-dnd.css`: floating preview | `box-shadow` | Browser-native drag image | `0 8px 28px oklch(0 0 0 / 0.16)` | Neutral, low-chroma elevation separates the grabbed item |
| Same: static card content | `color` | Browser-native preview inherited implicitly | `var(--board-text)` | Explicit host text token keeps the controlled preview readable |
| `style.css`: `.issue-card.is-dragging` | `opacity` | `0.4` | Rule removed; source is hidden and replaced with a measured slot | Prevent duplicate source and destination feedback |
| `style.css`: `.issue-card.drop-before` | `box-shadow` | `0 -3px 0 var(--board-text)` | Rule removed | Measured placeholder replaces the ambiguous thin insertion line |
| `board-views.tsx`: placeholder card content | `opacity` | Thin line with no card content | `0.3` | Faint recognizable content communicates the measured destination without duplicating the grabbed item |

## Compact filters and adjacent drawer — 0.1.23

No palette or host-font changes. Existing semantic type hues are reused.

| File / selector | Declaration | Previous | Replacement | Reason |
| --- | --- | --- | --- | --- |
| `style.css`: `.details-modal` | `box-shadow` | Inherited `.modal` `var(--shadow)` | `none` | Restore the original adjacent border-only drawer |
| Same | `outline` | Browser/default popup focus outline | `none` | Avoid a second perimeter; child controls retain focus-visible rings |
| `issue-filters.css`: popup | `background` | Shared `var(--popover)` | `var(--color-surface-elevated, var(--board-bg))` | Opaque host-backed elevated surface |
| Same | `color` | Shared `var(--popover-foreground)` | `var(--board-text)` | Explicit board text token |
| Same | `border` | Shared `1px` border token | `0` | Single perimeter comes from ring shadow |
| Same | `box-shadow` | Shared medium shadow | `0 0 0 1px var(--board-line), var(--shadow)` | Thin boundary and existing elevation |
| Heading Clear / field labels | `color` | Muted section headings | `var(--board-muted)` | Quiet labels separate fields from values |
| Select trigger | `border-color` | Selected pill `--border`; unselected transparent | `var(--board-line)` | Contained field boundary |
| Same | `background` | Selected pill `var(--muted)` | `transparent` | Let the elevated parent own the surface |
| Same | `color` | Inherited pill text | `var(--board-text)` | Explicit host text token |
| Select options popup | `background`, `color` | Wrapped pills on shared parent | Elevated host surface, board text | Separate nested options without losing theme |
| Counts | `color` | `var(--board-muted)` in pills | `var(--board-muted)` in aligned fields/options | Restore original tabular counts |
| Type icon slot | `color` | No type icons | `var(--board-muted)` fallback, existing type semantic colors | Restore visual recognition |
| Type icon badges in filters | `border`, `background` | Shared semantic capsule border/tint | `0`, `transparent` | Use colored icon in compact select without another container |
| Active trigger | `background`, `color` | Default ghost control | `var(--board-hover)`, `var(--board-text)` | Selected state visible alongside count |

Filter layout replaces wrapping pills (4px gaps, 36px height, 7px/10px padding, 6px radius, 13px text) with a 320px popup, 12px padding/radius, three rows with a 42px label column and 12px field gap. Selects retain 36px height, 7px radius and 13px text. Header is 13px/600; counts are 11px tabular. Option rows are 32px and increase to 44px for coarse pointers. Long epic text/chips truncate with full-title access. Custom pill transitions are removed; shared Select/Popover motion and reduced-motion behavior remain.

| File / selector | Declaration | Previous | Replacement | Reason |
| --- | --- | --- | --- | --- |
| `issue-details-polish.css`: selected type marker | `border` | `1px solid color-mix(in oklch, var(--issue-badge-tone, var(--issue-slate)) 24%, var(--board-bg))` | `0` | Remove redundant capsule inside the select; retain semantic icon color |
| Same | `background` | `color-mix(in oklch, var(--issue-badge-tone, var(--issue-slate)) 8%, var(--board-bg))` | `transparent` | Free width for the complete selected type label |

At a 360px drawer, the property tracks change from about112/87/112px to100/105/110px. Trigger padding changes8→6px and gap6→4px; the type marker uses14px instead of its22px capsule. Long/unknown selected values can wrap and grow the control instead of clipping. Common Task/Feature/P2 Normal values remain on one row; mobile retains two columns.


## Restored content and graph navigation — 0.1.24

No hue scale, host palette, or font is changed. New controls reuse established tokens; previous values below mean the equivalent content was absent unless noted.

| File / selector | Declaration | Previous | Replacement | Reason |
| --- | --- | --- | --- | --- |
| `list-parity.css`: label chips | `background`, `color` | No label chips | `var(--board-surface)`, `var(--board-muted)` | Quiet recognizable labels without another row |
| Same: label overflow | `background` | No overflow marker | `transparent` | Keep the +N count subordinate |
| Same: list/board blocker count | `color` | No prerequisite marker | `var(--issue-red)` | Reuse existing blocking semantics |
| Same: Chat | `color` | No independent list Chat target | `var(--board-muted)` | Match existing secondary actions |
| `issue-labels.css`: entry | `border`, `background`, `color` | Plain label input | `1px solid var(--board-line)`, `var(--board-bg)`, `var(--board-text)` | Contained Base UI input |
| Same: focus | `outline` | Shared input focus | `2px solid var(--board-text)` / 2px offset | Visible focus without changing the palette |
| Same: placeholder | `color` | Existing muted placeholder | `var(--board-muted)` | Explicit host token |
| Same: suggestions | `border`, `background`, `color`, `box-shadow` | No suggestions | `1px solid var(--board-line)`, `var(--board-bg)`, `var(--board-text)`, `var(--shadow)` | Opaque popup with existing elevation |
| Same: suggestion icon / highlighted row | `color`, `background` | No suggestions | `var(--board-muted)`, `var(--board-surface)` | Quiet icon and legible keyboard highlight |
| `composer-title.css`: title | `background` | TextInput board background | `var(--board-bg)` | Preserve surface while restoring multiline sizing |
| `graph.tsx`: arrow marker | `fill` | `currentColor` inherited from SVG | `context-stroke` from its path | Match the emphasized edge |
| `graph-polish.css`: critical / active links | `color`, `stroke-width` | Uniform link color / width | `var(--board-text)`, 1.75px / 2.5px | Restore salience without extra chrome |
| Same: minimap critical links | `stroke`, `stroke-width`, `opacity` | Uniform map links | `var(--issue-red)`, 1.4px, 0.72 | Existing blocking hue reveals critical paths |
| Same: minimap active links | `stroke`, `stroke-width`, `opacity` | Uniform map links | `var(--board-text)`, 2px, 1 | Selected relationship above background links |
| Same: minimap dimmed links | `opacity` | Shared graph dimming 0.35 | 0.28 | Restore neighborhood emphasis |

List label chips use 10px text / 16px line height, 1px/5px padding and 4px corners; existing row and touch targets remain. Suggestions use 13px rows, 36px minimum height, 8px popup corners and 4px highlighted-row corners. Autosizing title uses 24px line height, 40px minimum and 112px maximum, 7px vertical padding and no manual resize handle. Dependency cards inherit existing ID/status/type/priority tones; no additional colors are introduced.

## Reported chat activity — 0.1.25

No palette, host font, badge or theme token changes. Every new color-bearing declaration in `packages/agentboard/src/ui/issue-activity.css` reuses an existing audited token. Previous values mean the new Activity content was absent.

| Selector | Property | Previous | New | Purpose |
| --- | --- | --- | --- | --- |
| `.issue-activity .activity-entry + .activity-entry` | `border-top` | Absent | `1px solid var(--board-line)` | Separate adjacent reports without cards or elevation |
| `.issue-activity .activity-icon` | `color` | Absent | `var(--board-muted)` | Quiet default report marker |
| `.issue-activity .activity-completed .activity-icon` | `color` | Absent | `var(--issue-green)` | Existing completion meaning |
| `.issue-activity .activity-blocked .activity-icon`, `.issue-activity .activity-failed .activity-icon` | `color` | Absent | `var(--issue-red)` | Existing blocker/failure meaning |
| `.issue-activity .activity-meta time` | `color` | Absent | `var(--board-muted)` | Secondary timestamp |

Source guidance, empty states and controls inherit existing muted/text/ghost-button rules. Metadata is 12px, icons 16px, links have 40px minimum height and coarse-pointer targets are at least 44px. Browser-host verification shows the report inside the existing sheet with the bottom-right composer clear; no new fixed overlays were added.

## Compact sidebar and deletion — 0.1.26

No palette values or host theme declarations change. The board-spacing stylesheet contains no color declarations. All new color-bearing rules are listed below; previous absent means the new control did not exist.

| Selector | Property | Previous | New | Purpose |
| --- | --- | --- | --- | --- |
| `.modal.details-modal .issue-description > h3` | `color` | No visible heading | `var(--board-muted)` | Original restrained Description label |
| `.issue-delete-identity span` | `color` | Absent | `var(--board-muted)` | Secondary issue/project identity |
| `.issue-actions-menu .issue-delete-action` | `color` | Absent | `var(--issue-red)` | Existing destructive meaning distinguishes deletion from closing |

The confirmation inherits the existing modal background/text/border/shadow and backdrop; its button uses the existing shadcn destructive variant (`--destructive` at10% tint,20% hover; dark20%/30%). No new fill or hue is introduced. Header ID changes from inherited13px sans to11px host mono; title20px→18px, Description label11px/16px uppercase, all using existing host fonts. Header padding16px/20px and body16px match the original rhythm. Thin symmetric gutters apply to columns/body. Fixed tabs use existing surface and divider colors; their former sticky behavior does not change color. Fine-pointer property triggers32px, coarse44px; confirmation buttons retain44px coarse targets. Both fallback themes and the supplied dark host theme were browser-checked.

## Sidebar motion — 0.1.27

No color, font or surface tokens changed. Sheet/backdrop opacity now shares the original240ms easing with its transform; endpoints remain0/1. The narrow backdrop no longer layers an independent fade-in keyframe over the transition. Reduced-motion disables these fades as well as the scoped board reservation.

## Second sidebar comparison —0.1.28

Restored an8px circular status dot beside the issue ID using existing `.status-dot` state rules; no new color literals/tokens. Deferred uses the neutral base, blockers use danger, progress uses info, review uses warning and done uses success. Verified light blocked rgb186,38,35 and dark rgb250,66,62. Dot is decorative; labeled Status control continues to supply meaning. Removing two duplicate dividers changes hierarchy without changing surface colors.
