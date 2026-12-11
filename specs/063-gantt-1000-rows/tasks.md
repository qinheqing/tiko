---
description: "Task list for a Gantt of 1000 rows"
---

# Tasks: A Gantt of 1000 rows

**Input**: [spec.md](spec.md), [plan.md](plan.md)

## Phase 1: Slice `gantt-write-on-release`

- [ ] T001 Bench seed and script in `scripts/load/gantt/`, baseline numbers at 200 rows
- [x] T002 Gesture as an operation; bars, stages, milestones, resizers write on release; Esc, blur, pointercancel
- [x] T003 Tests rewritten to one write per gesture; edit by another person during a drag survives
- [x] T004 CHANGELOG, guide note on Esc

## Phase 2: Slice `gantt-live-rows`

- [ ] T005 Split, join and positions, shared fixtures, TS and Python
- [ ] T006 Binding writes and reads per entry; incremental `read()`; parse cache
- [ ] T007 Server live doc per entry; repair by changed entries; `gantt_mend` cases; trim message
- [ ] T008 Shape version on the socket, 1009 for old tabs, `UPGRADE` 4426
- [ ] T009 Startup migration `gantt_split`, split on room open
- [ ] T010 Bench on a raised stand in the PR; release note on no downgrade

## Phase 3: Slice `gantt-virtual-rows`

- [ ] T011 Row window with overscan and pinned rows; labels, timeline, columns
- [ ] T012 Board cap at 200 with "N more rows · Expand"; sleeping board copy
- [ ] T013 Tests with a mocked scroller; bench in the PR

## Phase 4: Slice `gantt-1000`

- [ ] T014 Limits 1000 rows and 768 KB, byte count shared by both sides
- [ ] T015 Toasts at every limit on web; 422 on REST and MCP
- [ ] T016 `read_gantt` cursor past a 100-row top level; contract
- [ ] T017 Budgets met on the bench; guide and CHANGELOG
