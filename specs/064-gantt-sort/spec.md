# Feature Specification: Sort a Gantt by its columns

**Status**: G1 and G2 approved 2026-12-19.

**Input**: Early users plan with columns from their tracker and their own fields: a team, an estimate, a quarter, a launch date. To answer "which epics land last" or "what does team Web own" they scroll a plan of hundreds of rows, because rows only keep the order someone dragged them into. They ask to sort by a column, by several at once if possible.

## Why

- Which fog does this clear: "what comes first by this measure?" in a big plan, without losing the order the team arranged.
- What this spec does not give: a flat list without the tree, a sort shared with others or kept in saved views, sorting in the API or MCP.

| Principle | How the feature passes it |
|---|---|
| Truth | Children stay under their parent; a sort never moves a task out of its branch. |
| Clarity | An arrow in the column header says what the rows are sorted by and which way. |
| Room to arrange | The order people dragged rows into is kept and comes back when the sort is cleared. |
| Calm | Sorting changes only what this person sees; nobody else's plan moves. |

## Decisions

1. **A sort is a personal view.** It changes only the order on this person's screen and is never written to the board, so other people, the API and MCP keep the manual order. It is remembered in this browser for this Gantt, and survives a reload, until the person clears it. Viewers of a board sort too, as they fold rows (#458).
2. **The tree stays.** Rows sort among their siblings: top rows among themselves, the children of each parent among themselves. A child never leaves its parent. Folded parents, filters and the 200 rows on the board work as today, on the sorted order.
3. **What sorts.** Every field column shown on the Gantt, own and tracker alike. The task column sorts by Name, Start or End, picked from a small menu on its arrow; Start and End are the bar's dates, a parent's taken from its whole branch. A row sorts by the value its cell shows: an empty own cell by the value it shows from its parent, a tracker cell only by its own (spec 061). A parent never borrows from its children.
4. **How to sort.** A header shows a sort arrow on hover. A click sorts by that column ascending, the next click descending, the third clears it. Shift+click adds the column as the next key, up to three; the header then shows the key's number next to its arrow. While a sort is on, a "Clear sort" button sits in the task column header, where viewers reach it too. The arrow is a separate button, since a click on a column's name already folds it.
5. **Order of values.** Numbers by value, dates by day, `list` fields in the order of their options, text in natural order without regard to case ("Task 2" before "Task 10"). Empty values go last both ways. Rows equal on every key keep their manual order.
6. **Editing while sorted.** Dates, stages, cells, links and adding rows work as usual; a new row takes its place by the sort. Dragging rows to reorder, indenting and outdenting are off while a sort is on, since "the row above" is no longer the plan's order; trying says "Clear the sort to move rows".
7. **Web app only.** No change to the board document, the REST API, MCP or `.tiko` files.

## Requirements

- **FR-001**: Sorting MUST change only the local order and MUST NOT write to the board.
- **FR-002**: Sorting MUST keep every child under its parent.
- **FR-003**: Clearing the sort MUST bring back the manual order exactly.
- **FR-004**: Up to three keys MUST combine in the order they were added.

## Success criteria

- A person sorts a 1000-row plan by a tracker column and a number column without a visible stall.
- Another person on the same board sees no change.

## Testing

- Unit: sibling sort with mixed types, empty values, ties keeping manual order, three keys, parents by their own values.
- Web app: sort, reload, sort is still there; clear brings the manual order; a viewer sorts; reorder and indent are off while sorted.
- By hand: two windows on one board, one sorts, the other does not move.

## Slices

1. **`gantt-sort`**: everything above, CHANGELOG line and the guide's Columns page.
