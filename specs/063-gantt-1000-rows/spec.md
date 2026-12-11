# Feature Specification: A Gantt of 1000 rows

**Status**: Draft for G1 and G2.

**Input**: Early users plan a quarter as hypothesis → epics → tasks, and bringing an epic along with its tasks (spec 059) fills a plan fast. A Gantt holds 200 rows today. Teams with a few hundred tasks per quarter hit that, and a plan with many stages hits the 256 KB content limit even before 200 rows. A measurement on plans of 200, 500 and 1000 rows with 0, 3 and 12 stages per row found three things that grow with the plan: every row is drawn even when it is far out of view, every edit sends the whole plan to the server and to everyone on the board, and a bar dragged across days sends it again for every day it crosses.

## Why

- Which fog does this clear: "the whole quarter in one plan". A team's plan stops being split across Gantts only because one is full.
- What this spec does not give: plans of any size, a plan spread over several boards, a different look for big plans.

| Principle | How the feature passes it |
|---|---|
| Truth | Two people editing different rows at once both keep their change; today the later write of the whole plan wins. |
| Clarity | One plan per quarter; the limit is stated where it is met, in numbers. |
| Room to arrange | Rows nest, move and drag in a plan of 1000 the same as in a plan of 20. |
| Calm | A big plan opens and scrolls without stalls; an edit sends only what changed. |
| Trust | Plans saved before keep every row and stage; nothing is cut to fit. |

## Decisions

### Sending less

1. **A drag writes once.** Dragging a bar, a stage, a milestone or a row shows the move locally and writes the plan when the pointer is released. Others on the board see the drag live through presence, as they see a card dragged on the canvas. Esc during a drag writes nothing. Waiting rows make way (spec 058) once, at the release, measured from where the drag began, as today.
2. **Rows are their own entries in the live board.** The plan keeps its settings (range, scale, columns, filters, rules) in one entry and each row in an entry of its own, keyed by row id with its place in the tree; milestones and dependency lines likewise. An edit sends the rows it changed, not the plan. Two people moving different rows at the same moment both keep their move. Order comes from a sortable position per row, so a move writes one row, not the list.
3. **The stored and exported plan stays one JSON document.** Export, import, copies, the REST API and MCP see the same `GanttContent` as today; the split exists only in the live board. A board saved before this spec is split the first time it is opened, by the server, in one step; a client that predates it is refused with "Reload to get the new version" rather than writing the old shape.

### Drawing less

4. **Only rows in view are drawn**, plus a screen above and below, in the expanded Gantt and on the board. Row positions come from the row height and the row's index among visible rows, so a drag, a lasso, auto-scroll, a dependency line to a row out of view and keyboard focus moving down the list work without the row being drawn. A dependency line to a row out of view is drawn to the edge of the drawn area with the row's name in its tooltip.
5. **The board's copy of a Gantt sleeps while the Gantt is expanded.** It keeps its size and its last frame; nothing in it re-renders until the expanded view closes.

### Limits

6. **1000 rows, a size limit per row, a total per plan.** A plan holds up to 1000 rows, 5 levels and 400 dependency lines as today. One row with its stages, people and values holds up to 8 KB; the whole plan up to 4 MB. The 256 KB content limit for a Gantt goes; other modules keep it.
7. **A full plan says so.** At 1000 rows, Add and a row's + show the toast of PR 445 with the new number; bring-along (spec 059) says how many fit, as today. A row over its size limit names the row and what to remove ("too many stages"). Never a silent no.

### Server and API

8. **The server checks what changed.** On a live edit it validates the rows that changed and the plan-wide rules they touch (tree, depth, lines between existing rows, totals), not the whole plan. A full check runs when a board is saved by REST, imported or split.
9. **`read_gantt` pages.** Up to 200 rows per answer, with a cursor; `branch`, `start` and `end` filter before paging, as today. `change_gantt` checks the plan the steps leave against the limits of Decision 6.

## Budgets

On the reference laptop of spec 019, in a production build, with Planning on:

- A plan of 1000 rows with 3 stages each: the expanded Gantt opens in under 1 s, scrolls at 60 fps, drags and lassos at 60 fps; with the CPU slowed four times, at 30 fps or more, no frame over 200 ms.
- A plan of 1000 rows with 12 stages each: opens in under 2 s, the same frame budgets.
- One edit of one row sends under 10 KB whatever the plan's size. A bar dragged across 30 days sends one write.
- The page's memory for the 1000-row plan stays under 400 MB.
- The main chunk grows by at most 6 KB gzipped. No new dependency.

## Requirements

- **FR-001**: Drags MUST write once on release (Decision 1).
- **FR-002**: The live board MUST hold a Gantt's rows, milestones and lines as separate entries, and boards saved before MUST be split without losing data (Decisions 2, 3).
- **FR-003**: The Gantt MUST draw only the rows in view and keep drag, lasso, lines and keyboard focus working for rows out of view (Decisions 4, 5).
- **FR-004**: Limits MUST be 1000 rows, 8 KB per row and 4 MB per plan, on both sides, and each limit MUST be stated where it is met (Decisions 6, 7).
- **FR-005**: The server MUST validate live edits by what changed (Decision 8); `read_gantt` MUST page (Decision 9).
- **FR-006**: The budgets above MUST hold, measured in each slice's PR.

## Testing

- **Live doc**: split and join round-trip on the landing cases of spec 059; two clients moving different rows at once keep both moves; an old-shape write is refused; a board split once is not split again.
- **Virtual rows**: drag a row from the top to row 900 with auto-scroll, lasso across the drawn edge, a line to a row out of view, arrow keys through the list, collapse a parent of 300 rows.
- **Limits**: 1000 rows, a row of 8 KB plus one stage, a plan of 4 MB, on web, REST, MCP and import; the toast and messages.
- **Server**: a live edit of one row in a 1000-row plan validates one row; a broken tree from a merge is repaired as today.
- **API and MCP**: `read_gantt` pages and cursors, `change_gantt` at the limits.
- **Bench**: a seeded stand with plans of 200, 500 and 1000 rows and 0, 3, 12 stages; numbers at 1x and 4x in each slice's PR.

## Slices

1. `gantt-write-on-release`: Decision 1. Small, ships on its own; helps 200-row plans today.
2. `gantt-virtual-rows`: Decisions 4, 5.
3. `gantt-live-rows`: Decisions 2, 3, 8.
4. `gantt-1000`: Decisions 6, 7, 9; raise the limits once 1–3 meet the budgets.

## Out of scope

- Plans over 1000 rows, and a limit an admin can change.
- Rows loaded on demand from the server; the whole plan still comes with the board.
- A lighter look for big plans (no stages, no people) to save drawing.
- The same split for other modules and for canvas cards.
