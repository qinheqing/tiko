# Feature Specification: A Gantt of 1000 rows

**Status**: G1 and G2 passed 2026-12-11; architecture and EGM reviews applied.

**Input**: Early users plan a quarter as hypothesis → epics → tasks, and bringing an epic along with its tasks (spec 059) fills a plan fast. A Gantt holds 200 rows today, and a plan with many stages hits its 256 KB content limit before that. A measurement on seeded plans of 200, 500 and 1000 rows with 0, 3 and 12 stages per row found four costs that grow with the plan:

- every row is drawn, even far out of view, and the board's copy of an expanded Gantt is drawn too;
- every edit sends the whole plan to the server and to everyone on the board, because the plan is one value in the live board;
- a bar, stage or milestone dragged across days sends the whole plan again for every day it crosses;
- every edit makes each open tab compare, copy and parse the whole plan several times.

## Why

- Which fog does this clear: "the whole quarter in one plan". A team's plan no longer has to be split across Gantts because one is full.
- What this spec does not give: plans of any size, a plan spread over several boards, a lighter look for big plans.

| Principle | How the feature passes it |
|---|---|
| Truth | Two people editing different rows at once both keep their change; today the later write of the whole plan wins. |
| Clarity | One plan per quarter; every limit is stated where it is met, in numbers. |
| Room to arrange | Rows nest, move and drag in a plan of 1000 the same as in a plan of 20. |
| Calm | A big plan opens and scrolls without visible stalls; an edit sends only what changed. |
| Trust | Plans saved before keep every row and stage; nothing is cut to fit. Undo after someone else's edit on another row works, where today it is used up and does nothing. |

## Decisions

### A drag writes once

1. **Bars, stages, milestones and the column and label resizers write on release.** During the drag the move and the pushes it causes (spec 058) are drawn locally each frame; nothing is sent. On release the move is applied to the plan as it is at that moment, not to a copy taken when the drag began, so edits by others during the drag survive; if the dragged row or stage was removed meanwhile, the drag ends without a write. Esc during a drag cancels it. Others see the result on release, as for row drags today (spec 052 Decision 19). This amends spec 058 Decision 6 ("a drag pushes as it goes"): the pushes are previewed as it goes and written once.

### Rows as their own entries in the live board

2. **Shape.** In the live board (the shared document every open tab syncs, spec 009) a Gantt node's data holds, instead of one `content` value:
   - `plan`: the settings (range, scale, columns, widths, filters, rules, people mode), one value;
   - `rows`: a map from row id to `{ place: { parent, pos }, body }`, where `body` is the rest of the row (title, key, dates, stages, values, flags) as one value and `pos` a number ordering a row among its siblings, ties broken by row id, the same scheme as canvas node order;
   - `milestones` and `links`: maps from id to the item.

   A row's body is valid on its own (a leaf spans its stages), so it can be written and checked alone. Place and body are separate so that a move and a date edit of the same row by two people both stay. A move writes the moved row's place only.
3. **Split and join live in one layer.** The live binding in the web app and the live document on the server split a plan when writing and join it when reading. Everything above them (the Gantt, the canvas, search, REST, MCP, export, import, copies, saved boards) keeps seeing one `GanttContent` as today. Writes from REST, the API and the web app go through the same per-row diff, so a save that changes one row writes one row, and one that keeps the order writes no positions.
4. **Cost per edit follows the change.** Parsing, comparing and copying a plan in the web app cost in proportion to the rows that changed: unchanged rows keep their identity between renders, so each row draws again only when it changed. Slice 2 reads only the nodes a change touched and parses a module's content once per change; keeping row identity across another person's edit follows if the bench of slice 4 needs it.
5. **One migration, at server start.** The first server process of the release splits every stored Gantt in one storage migration, before any tab can open a board; the stored version and updated time do not change. A node that still has `content` is in the old shape wherever it comes from (a restore, an import, a rollback and upgrade again): the server splits it and removes `content`. No client ever writes `content`.
6. **Old tabs reload.** The live connection carries a shape version. The server closes a connection without it with the existing "too big" close code, which every tab of an earlier release already answers by reloading, and the reload brings the new app. A new close code with a visible "Reload to get the new version" message is added to the live contract for the next change of shape. Going back to an earlier release after this migration is not supported; the release notes say so.

### Keeping the merged plan valid

7. **The server repairs what a merge breaks, row by row.** Two valid edits can merge into an invalid plan. The server checks the rows that changed and the plan-wide rules they touch, and fixes each case the same way every time:
   - a row whose parent is gone, or a parent cycle: the row moves to the top level, at the end;
   - a row deeper than 5 levels: lifted to level 5;
   - a leaf whose dates no longer span its stages: its dates are fitted to them;
   - a line to a missing row, to itself, or a second line for the same pair: dropped (a line between a row and its ancestor stays: the Gantt allows it today);
   - two stages with one id: the later gets a new id;
   - more than 1000 rows or 400 lines: the newest are dropped; the toast naming how many, to the person who added them, comes with slice 4.

   The web app applies the parent and depth rules when it joins a plan, so tabs agree before the repair arrives. A full check of the whole plan runs on REST saves, imports and the migration.

### Drawing less

8. **The expanded Gantt draws only rows in view**, plus 20 rows above and below. Row positions come from row height and the row's index among shown rows, so drag, lasso, auto-scroll and dependency lines work for rows that are not drawn; a line whose span crosses the view is drawn in full. A row being dragged, being renamed or with an open popover stays drawn while it is out of view. With no measured size (tests, a first frame) every row is drawn.
9. **The board shows up to 200 rows of a Gantt.** Past 200 shown rows, the Gantt on the board ends with "N more rows · Expand"; the expanded view shows them all. No board today changes, since none has more than 200 rows. While a Gantt is expanded its copy on the board keeps its last frame and does not draw or write.

### Limits

10. **1000 rows and 768 KB per plan.** A plan holds up to 1000 rows, 5 levels and 400 dependency lines. Its size is counted as the plan's JSON without spaces, in UTF-8 bytes, the same way in the web app and on the server, and may not pass 768 KB: one message on the live connection stays under its 1 MB limit even when a whole plan is pasted, copied or brought back by undo. This holds 1000 rows with about 3 stages each, or 500 rows with about 10. The 256 KB content limit goes for the Gantt; other modules keep it. Per-row limits stay as today (20 stages, 10 people per stage, 20 field values).
11. **A full plan says so.** At 1000 rows, Add and a row's + show a toast with the number, as they do at 200 since PR 445. At the size limit, Add, paste and bring-along say "This plan is full: 768 KB of 768 KB. Remove rows or stages to add more." Bring-along (spec 059) says how many fit, as today. Never a silent no.

### API

12. **MCP `read_gantt` keeps its fold at 100 rows** (spec 047): a bigger plan answers its top level with what each row holds and a note, and `branch`, `start` and `end` narrow it. When even the top level passes 100 rows, the answer holds the first 100 and a cursor for the next. This amends spec 047. REST `GET` of a Gantt stays whole. A `change_gantt` answer that lists many moved rows folds the same way. `change_gantt` checks the plan its steps leave against Decision 10.

## Budgets

Measured in a production build on the maintainer's laptop (Apple M-series), headless Chrome at 1600×1000, by the seeded bench of slice 1: plans of 200, 500 and 1000 rows with 0, 3 and 12 stages, 400 lines on the 1000-row plans, Planning on. Frame figures are p95 over a scripted 90-step gesture; "open" runs from the Expand click to the first drawn row; memory is the page's JS heap after open.

- 1000 rows with 3 stages each, expanded: opens in under 1 s; scroll, drag and lasso at 60 fps at p95; with the CPU slowed four times, 30 fps or more and no frame over 200 ms, except the frame that commits a drop, which stays under 200 ms at normal speed.
- The same plan on the board with the Gantt not expanded: the board opens in under 2 s.
- One edit of one row sends under 10 KB; committing it redraws the rows in view (redrawing only the changed rows is issue 446). A bar dragged across 30 days sends one write.
- Page memory for that plan stays under 400 MB.
- Server, on the existing live metrics: checking a one-row edit of a 1000-row plan under 20 ms (it validates the whole plan once); a save of that board under 100 ms.
- The main chunk grows by at most 6 KB gzipped. No new dependency, no new ENV variable.

## Requirements

- **FR-001**: Drags and resizers MUST write once on release, applied to the plan as it is then, and Esc MUST cancel (Decision 1).
- **FR-002**: The live board MUST hold a Gantt as the shape of Decision 2, split and joined only in the live layers, with per-row writes (Decisions 2, 3).
- **FR-003**: Each edit's cost in the web app MUST follow the rows it changed (Decision 4).
- **FR-004**: Stored Gantts MUST be split once at server start without changing their version, and old-shape nodes MUST be split wherever they come from (Decision 5).
- **FR-005**: Old tabs MUST reload; the live contract MUST get the shape version and the new close code (Decision 6).
- **FR-006**: The server MUST repair merged plans by the rules of Decision 7 and check live edits by what changed.
- **FR-007**: The expanded Gantt MUST draw only rows in view and keep drag, lasso and lines working; the board MUST show at most 200 rows and the expanded copy MUST sleep (Decisions 8, 9).
- **FR-008**: Limits MUST be 1000 rows and 768 KB, counted the same on both sides, each stated where met (Decisions 10, 11).
- **FR-009**: `read_gantt` MUST page past a 100-row top level; `change_gantt` MUST check Decision 10 (Decision 12).
- **FR-010**: Slices 1–3 MUST report the bench in their PR on a stand with the row limit raised; slice 4 MUST meet the budgets before it merges.

## Testing

- **Write on release**: one write per bar, stage and milestone drag and per resize; Esc writes nothing; another person's edit during a drag survives the release; a row removed during its drag ends the drag without a write; pushes previewed during and written once.
- **Live shape**: split and join round-trip on the landing cases of spec 059; a move and a date edit of one row by two clients both stay; two clients moving different rows both keep their moves; a one-row edit sends one row; a REST save that keeps the order writes no positions.
- **Migration**: a stored board is split at start with its version and updated time unchanged; a second start changes nothing; an old-shape node from a restore or an import is split; a connection without the shape version is closed and the tab reloads.
- **Repair**: one test per case of Decision 7, each from two valid edits merged; the toast at 1000 rows and 400 lines.
- **Web app cost**: a one-row edit re-renders one row; each zod parse of the plan is replaced or happens once per change.
- **Drawing**: drag a row from the top to row 900 with auto-scroll; lasso across the drawn edge; a line to a row out of view; a dragged bar out of view keeps its capture; a Gantt with 300 rows on the board shows "100 more rows · Expand"; the board copy does not draw while expanded.
- **Limits**: 1000 rows, 768 KB counted the same in the web app and on the server, Cyrillic titles; Add, paste, bring-along and import at both limits on web, REST and MCP.
- **API and MCP**: `read_gantt` with a 300-row top level pages; a 1000-row plan folds; `change_gantt` at the limits.
- **Bench**: the seeded plans above, at 1x and 4x, numbers in each slice's PR.

## Slices

1. `gantt-write-on-release`: Decision 1, and the bench script and seed. Ships on its own.
2. `gantt-live-rows`: Decisions 2–7. Owns `frontend/src/live/*`, `backend/app/domain/live.py`, `backend/app/domain/modules/*`, the storage migration and the live contract.
3. `gantt-virtual-rows`: Decisions 8, 9. Owns `frontend/src/modules/gantt/*` and `frontend/src/canvas/ModuleExpanded.tsx`; can run beside slice 2.
4. `gantt-1000`: Decisions 10–12, one release after slice 2 has run at 200 rows.

## Out of scope

- Plans over 1000 rows or 768 KB, and limits an admin can change.
- Showing others a bar or stage while it is being dragged; they see the result on release.
- Rows loaded on demand from the server; the whole plan still comes with the board.
- Windowed drawing of a Gantt on the board past 200 rows; Expand shows the rest.
- The same split for other modules and for canvas cards.
- Going back to an earlier release after the migration.
