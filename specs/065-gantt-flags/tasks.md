---
description: "Task list for risks and blockers on Gantt stages"
---

# Tasks: Risks and blockers on Gantt stages

**Input**: [spec.md](spec.md), [plan.md](plan.md)

## Phase 1: Slice `feat/gantt-flags`

- [x] T001 [P] Backend: `Flag` on stages and `flagReasons` in the schema, domain tests, old content unchanged
- [x] T002 [P] Backend: `flag` in `update_stage` and the read, OpenAPI, 047 contract, MCP docstring, smoke
- [x] T003 [P] Web: zod mirror, `flags.ts` with unit tests
- [x] T004 Web: popover Status and reason, ring, reason text, label icon and parent count, "Show risk and blocker reasons"; component tests
- [x] T005 Live fixture with a flagged stage; demo plan flags and the Kickoff done fix
- [x] T006 DESIGN.md, guide stages page, CHANGELOG

## Phase 2: Slice `feat/gantt-status-filter`

- [ ] T007 `filters.ts`: Plan status matching, overdue, unit tests on a three-level tree
- [ ] T008 `GanttFilters.tsx`: Plan status choice, options and chips
- [ ] T009 Backend: `status` skipped in `stage_refs`, passed through in transfer; view and transfer tests
- [ ] T010 Guide columns and filters page, CHANGELOG
