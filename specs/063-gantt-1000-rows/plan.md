# Plan: A Gantt of 1000 rows

## Slice 1 `gantt-write-on-release`

- **Gesture as an operation.** `frontend/src/modules/gantt/gesture.ts` (new): a gesture holds the last move as a function `(content) => content` (bar span, parent span, stage span, milestone date, column width, label width), not a copy of the plan. While it runs, `GanttModule` draws `op(content)` from local state and calls no `write`; on `pointerup` it writes `op(latest content)` through the same `onChange` chain (`fitLeaves`, `syncDone`, `pushInGesture`/`pushDependents`, `detachEdited`). An op whose row, stage or milestone is gone returns the plan unchanged, and an unchanged plan is not written.
- Callers: `GanttBar.move` (`GanttBar.tsx:69`), `onParentSpan` (`GanttModule.tsx:337`), `StageBar.move` (`GanttStages.tsx:~287`), `Milestone.tsx:41`, `ColumnResizer.tsx:23` and the label width (`GanttModule.tsx:690`) hand an op to the gesture instead of calling `onChange`. Stage draw already writes once.
- **Esc.** A capture-phase window `keydown` while a gesture runs drops it, as `useRowDrag.ts:383` does for rows; the module's own Esc handler (`GanttModule.tsx:586`) skips while a gesture runs. Blur and `pointercancel` drop it too.
- The gesture base set at `onPointerDownCapture` (`GanttModule.tsx:640`) stays the base for the push preview; the commit re-runs the pushes on the latest plan.
- **Bench.** `scripts/load/gantt/seed.py` (stdlib, plans of 200/500/1000 rows × 0/3/12 stages, 400 lines, Planning on) and `scripts/load/gantt/bench.mjs` (Playwright from `frontend/node_modules`, open, scroll, row drag, bar drag, sent bytes through a wrapped `WebSocket.prototype.send`, heap, at 1x and 4x CPU). The stand raises limits by a local patch named in `scripts/load/README.md`; no limit becomes an ENV variable. Numbers go into each slice PR; the tables stay in `tmp/private`.
- Tests: `GanttModule.test.tsx` 204 (resizer), 264, 278, 293, 343, 404, 444, 1099 now assert one write on `pointerUp`; new cases per spec Testing (Esc, another edit during the drag survives, a removed row ends the drag without a write).

## Slice 2 `gantt-live-rows`

### Shape, shared by both sides

- `frontend/src/live/gantt-shape.ts` and `backend/app/domain/gantt_shape.py`: `split(content) -> {plan, rows, milestones, links}` and `join(parts) -> content`, pure, with `live/gantt-shape.fixtures.json` read by vitest and pytest (as `projection.fixtures.json` is). Join orders rows by parent, then `(pos, id)`, depth first, like `_ordered` (`live.py:105`).
- **Positions.** `place(old_parts, new_content)`: a row keeps its `pos` while its order among siblings is unchanged; a moved or new row gets a number between its new neighbours, the scheme of `LiveBinding.reorder` (`binding.ts:243`). A save that keeps the order writes no positions.
- Parent and depth rules of spec Decision 7 run in `join` on both sides, so tabs agree before the server repair.

### Web app

- `live/binding.ts`: for a Gantt node `writeNode` writes `data.plan` as one value and `data.rows`, `data.milestones`, `data.links` as nested `Y.Map`s, one entry per id, diffing per entry. Each row's `canon` is cached by object identity (`WeakMap`, as `local()` does for nodes), so an edit compares only rows whose object changed.
- `read()` (`binding.ts:65`) stops calling `toJSON` on every node after each transaction: it keeps the last JSON per node and rebuilds only nodes touched by the transaction (`afterTransaction` gives the changed types); a Gantt node is rebuilt by joining with unchanged rows kept as the same objects.
- `live/doc.ts`: `toDoc`, `storedNode`, `jsonNode`, `toJson` gain the split; `projection.fixtures.json` gets a Gantt case.
- **Shape version.** `useLiveBoard.ts:151` passes `params: { shape: '2' }` to `WebsocketProvider`. New close code `UPGRADE = 4426` in the list at `useLiveBoard.ts:47`: a toast "A new version of tiko is out. Reload to get it." with Reload, no retry.
- **Cost per edit.** The zod parse of the whole plan at `ModuleNode.tsx:24`, `ModuleExpanded.tsx:35`, `module-controls.tsx:13`, `node-tasks.ts:16` and `search/index.ts:180` goes through one cache keyed by the content object; the binding hands the same object back for an unchanged plan, so a parse happens once per change. Row components are memoized on their row object.

### Server

- `domain/live.py`: `stored_node` splits a Gantt module's `content`, `json_node` joins it; `_put_node` and `write` (`:305-347`) write and diff per entry; `_watch_changes` records the row, milestone and link ids under a node's path, not only the node id.
- **Repair** (`repaired`, `:152`): a Gantt node whose only changes are its entries is checked by those entries (a `Row`, `Milestone` or `Link` model each), the plan value if it changed, and the plan-wide rules in `domain/modules/gantt_mend.py` (new, pure): one function per case of spec Decision 7, returning the mended content and notes. The whole-node `TypeAdapter` check stays for new nodes, nodes with other changed fields and the full check (`:437`). A bad entry is restored from `previous` or dropped if new, instead of restoring the whole plan. The size limit uses per-entry byte counts kept with the touched sets.
- **Toast for dropped rows.** `mend` names the session that added the dropped rows; the room sends it a `GANTT_TRIMMED = 102` message with the count, next to `PLANNING_CHANGED`/`VOTES_CHANGED` (`live.py:48`).
- **Shape version.** `api/live.py:44` and `api/public.py:103` read `shape` from the query; without it the socket is accepted and closed with `TOO_BIG`, which tabs of earlier releases answer by reloading (`useLiveBoard.ts:245`). `UPGRADE = 4426` joins the codes at `live.py:39`. `adapters/live/workers.py` passes the query to the worker.
- **Migration.** `adapters/storage/gantt_split.py`, `split_once(db)`, called from `main.py:311` after `demo_split.move_once`, the same pattern: xact advisory lock, `server_settings` marker, `db.jobs()`. For every board whose `ydoc` holds a node with `content`: open `LiveDoc(state)`, `live.split_gantts()` in one transaction, `UPDATE boards SET ydoc = …` without touching `version` or `updated_at`; a state that cannot be read becomes `ydoc = NULL` and is rebuilt from the JSON doc on open, as `_rename_cards` does (`copy_sqlite.py:22`). The JSON doc and `board_copies` already hold the joined plan and do not change.
- `Room.__init__` (`rooms.py:128`) and `LiveRooms.put`/`apply` (`:640-699`) call `split_gantts()` too, so an old-shape state from a restore or an older backup is split in the room process before anyone joins; clients never split.
- Everything above the live layers (`api_gantt.py`, `gantt_steps.py`, `gantt_bring.py`, `batch.py`, `copies.py`, `transfer.py`, `preview.py`, MCP) keeps reading the joined `content` from the JSON doc and is not touched.

### Tests

- Shared fixtures for split, join and positions; `test_live_doc.py`: a one-row edit writes one entry, a move and a date edit of one row from two docs both stay, two moves of different rows both stay, each mend case from two valid edits; `test_live.py`: a socket without `shape` is closed with 1009, the trim message; `test_postgres.py`: the migration keeps `version` and `updated_at`, a second run changes nothing, an unreadable state becomes NULL; `binding.test.ts`: one row written, unchanged rows keep identity, undo of a row edit after a remote edit of another row.

## Slice 3 `gantt-virtual-rows`

- `modules/gantt/useRowWindow.ts` (new): from the `[data-expanded-scroll]` scroller's `scrollTop` and `clientHeight`, the row count, `rowHeight()` and a set of pinned indices, the range to draw with 20 rows of overscan; with `clientHeight` 0 (jsdom, first frame) it returns every row.
- `GanttModule.tsx` labels (734-783), timeline rows (907-984) and `GanttColumns.tsx:104` draw only the range, between two spacer `div`s of `index × rowHeight`. Pinned: the dragged row and the rows of a drag group (`DragStore`), the row being renamed, a row with an open popover, the row under a bar gesture.
- Geometry already comes from indices: `bars` (`GanttModule.tsx:322`), `Links.tsx`, `useRowDrag.ts` (`layoutOf`, `updateLasso`, `grab`), card drop (`rows.ts:137`). `bars` keeps every row, so lines to rows out of view draw in full.
- **Board cap.** On the board (`expanded` false) `visible` is cut to 200 rows and a footer row "N more rows · Expand" calls the host's expand; `bodyHeight` (`rows.ts:70`) counts the shown rows.
- **Sleeping copy.** `ModuleNode.tsx`: while its node is the expanded one, it returns the last rendered element and skips parse and render.
- Tests: `GanttModule.test.tsx` with a mocked scroller size: drag from the top to row 900 with auto-scroll, lasso across the drawn edge, a line to a row out of view, a bar captured out of view; a 300-row board shows "100 more rows · Expand"; `ModuleNode.test.tsx`: no render while expanded.

## Slice 4 `gantt-1000`

- `rows.ts:29`, `gantt_steps.py:30`, `gantt.py:129` to 1000.
- **Size.** `MAX_CONTENT_BYTES` (`modules/__init__.py:10`) becomes per kind: Gantt 768 KB, others 256 KB; counted as `len(json.dumps(content, separators=(",", ":"), ensure_ascii=False).encode())` on the server and `new TextEncoder().encode(JSON.stringify(content)).length` in the web app (`modules/gantt/size.ts`), with shared fixtures (Cyrillic titles, numbers).
- Add, a row's +, paste, duplicate and bring-along check rows and bytes before writing and show the toasts of spec Decision 11; `acceptCard` (`rows.ts:130`) too.
- **MCP.** `api_gantt.narrow` (`:325`): when the top level alone passes 100 rows, the first 100 and a `cursor` (the next index, opaque string); `read_gantt` (`mcp.py:267`) takes `cursor`. `change_gantt` checks the result against the size limit with a 422 that names it. Contract and guide notes.
- Guide (Gantt page limits), CHANGELOG.

## Order and ownership

Slice 1 first. Slices 2 and 3 in parallel worktrees: slice 2 owns `frontend/src/live/*`, `backend/app/domain/live.py`, `backend/app/domain/modules/*`, `backend/app/adapters/live/*`, the migration; slice 3 owns `frontend/src/modules/gantt/*`, `canvas/ModuleExpanded.tsx`, `canvas/nodes/ModuleNode.tsx`. The parse cache of slice 2 touches `ModuleNode.tsx` and `ModuleExpanded.tsx`: it lands after slice 3 or is rebased onto it. Slice 4 one release after slice 2. Slices 1–3 go as one PR if they are ready together (CodeRabbit allows one review an hour).
