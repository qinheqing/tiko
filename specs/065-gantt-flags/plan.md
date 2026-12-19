# Plan: Risks and blockers on Gantt stages

Architect review 2026-12-19 (Fable, high): six spec claims fixed against the code, decisions below.

## Slice 1 `gantt-flags`

### Backend

- `domain/modules/gantt.py`: `Flag(kind: Literal["risk", "blocker"], reason: 1–200 chars | None)`, `Stage.flag: Flag | None`, `GanttContent.flagReasons: bool | None` (only `false` is written).
- `domain/gantt_steps.py`: `flag` in `Step` and in `_FIELDS["update_stage"]` only; `"flag" in model_fields_set` with `None` clears it, as `done`; an object replaces it whole; reason trimmed, empty means none. Parent and Planning off refused as today.
- `domain/api_gantt.py`: `FlagOut` with its own absent-not-null serializer; `StageOut.flag` as stored, closed stages too.
- `api/mcp.py`: `update_stage` docstring. `make openapi`, contract `specs/047-api-gantt/contracts/api-v1-gantt.md`, `scripts/smoke.py`.
- `domain/welcome.py`: one risk and one blocker on the demo plan (`_planned_gantt`); fix its Kickoff row, stored `done=True` with a stage left open.

### Web

- `modules/gantt/schema.ts`: zod mirror; the reason's `.max(200)` counted in code points, as Pydantic counts.
- New `modules/gantt/flags.ts`: open flag of a stage, worst of a row, worst and count of a branch; unit tests.
- `GanttStages.tsx`: Status choice and reason in the popover, committed on blur, Enter and close (flush in effect cleanup); outer ring composed with the type's inset shadow; reason text right of the bar, `pointer-events-none` for editors, `title` for viewers, hidden under ~24px of room or when clipped at the range end.
- `GanttBar.tsx`: `DatesTip` wraps a long line. `GanttLabel.tsx`: icon and parent count. `GanttModule.tsx`: wiring, "Show risk and blocker reasons" in the view menu.
- `live/gantt-shape.fixtures.json`: one flagged stage (read by both suites). `DESIGN.md`: ring colours and their meaning next to the away ring.

### Docs

- Guide `gantt/stages.mdx`, CHANGELOG.

## Slice 2 `gantt-status-filter`

- `modules/gantt/filters.ts`: `status` handled apart from field keys. The existing pass runs over the other keys; when `status` is present only leaves of its result that match a value seed the shown set, then their ancestors. Overdue by `today()` passed in, strict `<`, never on a guessed end. Without tasks at hand task rows pass Done, Not done and Overdue.
- `GanttFilters.tsx`: "Plan status" in Filter by with five fixed options and chip labels.
- Backend: `boards.py` `stage_refs` skips `status`; `transfer.py` passes `status` through like `person`; key comments in `gantt.py` and `planning.py`. Tests: a view with `status` round-trips, a `.tiko` file keeps it.
- Guide `gantt/columns-and-filters.md`, CHANGELOG.

## Order

Slice 2 after slice 1: both touch `GanttModule.tsx`. Inside slice 1 backend and web are disjoint until the fixture, DESIGN.md and docs.

## Risks

- A tab on an old bundle strips `flag` and `flagReasons` on its next write; accepted, as with earlier fields.
- The 120px label column gets crowded (checkbox, icon, count, progress).
- Reason text sits under link arrows and the connect handle at the row's end.
- The "On hold" type (hue 25) gives a red ring low contrast; check in light and dark.
