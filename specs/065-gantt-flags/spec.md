# Feature Specification: Risks and blockers on Gantt stages

**Status**: G1 and G2 approved 2026-12-19.

**Input**: Teams that plan in their own Gantt tools mark a stage as "at risk" or "blocked" and write why, so the plan shows trouble before the dates slip. In tiko a stage is either done or not; a blocked stage looks the same as a healthy one, and the reason lives in a chat or in someone's head. The same teams filter the plan by status — blockers, risks, overdue, done or not — to run a sync over only what needs talking about.

## Why

- Which fog does this clear: "what is stuck, and why?" A blocked stage is red on the plan with its reason one hover away, and one filter shows only the trouble.
- What this spec does not give: a "needs attention" list with a counter (Д66.4), comments on a stage (Д66.3), status from the tracker, notifications.

| Principle | How the feature passes it |
|---|---|
| Truth | A mark is what a person said about tiko's own plan; tiko never invents a risk. Overdue is computed from dates and today, not typed. |
| Clarity | Red is blocked, amber is at risk; the reason is one hover away, in the bar's tooltip. |
| Room to arrange | A mark changes no dates and moves no rows. |
| Calm | Marks are quiet until set; reasons stay in the tooltip, not on the plan; no alerts. |
| Trust | Undo takes a mark back; viewers see marks and cannot change them. |

## Decisions

### The mark

1. **A stage has one optional flag: risk or blocker, with a reason.** Stored as `flag: {kind: "risk" | "blocker", reason?: string}` on the stage; the reason is 1–200 characters, an empty one is absent; no flag is absent, so content saved before stays the same. Planning on, as stages are. Backend and frontend schemas land together, with the same limit counted the same way, since either side alone drops unknown fields on the next save.
2. **Set in the stage popover.** A "Status" choice: None, Risk, Blocker; Risk or Blocker shows a reason field. The reason is saved on blur, Enter or when the popover closes, as a row's title is: one Undo step, and no rewrite of the row on every key while a teammate edits it. None removes the flag. Task rows' stages take flags too: stages are tiko's plan. The bare bar of a leaf without stages has no Status choice, as it has no Done.
3. **A flag counts only on an open stage.** Open means the stage is not done and its row is not done (a task done in its tracker closes its stages, spec 050). A closed stage keeps its flag but does not draw it or count it; reopening brings the mark back.

### How it looks

4. **On the bar:** a ring outside the bar, `--destructive` for blocker, `--warning` for risk. The inset red ring and "!" of a person away stay as they are, so the two do not read as one. The reason shows in the bar's tooltip, whole and wrapped, not on the plan: text beside the bars crowded it and was cut where stages sit close. Viewers get bar tooltips too: the bar alone opens to their pointer for hover, without clicks or drags.
5. **In the row:** a small icon in the label column, the worst kind of the row's open stages (blocker over risk). A parent shows the worst kind over its branch's leaves with the count of open flagged stages, titled "1 blocker, 1 risk", so a folded group still tells. A parent's own stages are hidden leftovers and do not count.
6. **No reason text on the plan, no switch for it.** The tooltip already shows the reason.

### Filters

7. **A "Plan status" filter in the existing filter bar**, next to fields and Person: Blocker, Risk, Overdue, Done, Not done. Stored in `filters` under the key `status` (values `blocker`, `risk`, `overdue`, `done`, `not_done`), so it shows as a chip and saves into views. Values within it match any; across keys all must match, as today. The label is not "Status", so it does not clash with a tracker's Status column.
8. **What matches.** Only leaves match a plan status; their parents show above them. Blocker or Risk: an open stage has that flag. Done and Not done: the leaf's done state from spec 050, a task not loaded yet counting as not done. Where tasks are not at hand at all (sizing the module, placing a dropped card) task rows count as not done, so a drop lands among the rows on screen. Unknown values are ignored. While a bar or stage is dragged, rows keep their place in the filter until the drop. Overdue: the leaf is not done and it, or an open stage, ended before today in the browser's date; ending today is not overdue, weekends count. A row that follows a tracker task without a due date, whose end tiko guessed or set itself, is never overdue by that end.

### Where else

9. **API and MCP.** The Gantt read (spec 047, `read_gantt`) returns `flag` on stages as stored, closed ones included, so an agent can clear it; an absent reason stays absent, never `null`. `update_stage` (spec 056) takes `flag`: left out keeps it, `null` clears it, an object replaces it whole; the reason is trimmed, empty after trimming means none, over 200 characters is refused. No rollup or overdue in the API. An addition to v1.
10. **Undo, live, transfer.** A flag is a change of the module's content: Undo, live to others, `.tiko` files and copied modules; a `.tiko` file passes the `status` filter key through as it does `person`. The demo's sample plan, the one with stages, gets one risk and one blocker; the welcome board's Gantt has no stages and stays as it is.

## Requirements

- **FR-001**: An editor MUST set, change and clear a risk or blocker with a reason on a stage.
- **FR-002**: A flagged open stage MUST show a coloured outline and its reason in the bar's tooltip.
- **FR-003**: A row and a parent MUST show the worst open flag in their branch, a parent with a count.
- **FR-004**: The Plan status filter MUST narrow rows by Blocker, Risk, Overdue, Done, Not done and MUST save into views.
- **FR-005**: The API read MUST return `flag`, and `update_stage` MUST set and clear it.
- **FR-006**: Viewers MUST see flags and MUST NOT change them.

## Success criteria

- In a 200-row plan a person finds every blocked stage and its reason with one filter.
- Content saved before this spec opens and saves unchanged.

## Testing

- Domain: `flag` stored and absent; reason length; `update_stage` sets and clears; old content validates unchanged.
- Frontend unit: worst flag and count over a branch; done stages left out; Plan status filter for each value under a three-level tree, overdue against a fixed today, a guessed end never overdue; a view with `status` round-trips.
- Component: popover sets, Enter, blur and closing keep the reason once; outline drawn and the reason in the tooltip; a done stage shows no flag; viewer cannot edit.
- `make check`, `make smoke` (API read shape changes).

## Slices

1. `gantt-flags`: Decisions 1–6, 9, 10; guide `gantt/stages.mdx`; CHANGELOG.
2. `gantt-status-filter`: Decisions 7–8; guide `gantt/columns-and-filters.md`; CHANGELOG.

## Out of scope

- "Needs attention" list and "Copy as list" (Д66.4).
- Flags on rows without stages: add a stage to flag the work. Flags on milestones.
- A "Milestones" value in the Plan status filter: milestones are not rows, a row filter leaves them shown.
- Reading a tracker's own flag (Jira "Flagged") as a blocker; a separate idea.
- Notifications when a stage gets blocked.
