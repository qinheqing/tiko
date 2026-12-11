"""What two valid edits of one Gantt can break when they merge, fixed the same way every time.

The tree itself (a parent gone, a ring, too deep) is fixed when the plan is joined
(`gantt_shape.join`); the rest is fixed here, before the plan is checked (spec 063 Decision 7).
"""

import json
import uuid
from typing import Any

from pydantic import TypeAdapter, ValidationError

from app.domain.modules.gantt import GanttContent, Link, Milestone, Row

Item = dict[str, Any]
_LISTS: dict[str, TypeAdapter] = {
    "rows": TypeAdapter(Row),
    "milestones": TypeAdapter(Milestone),
    "links": TypeAdapter(Link),
}


def _limit(name: str) -> int:
    for meta in GanttContent.model_fields[name].metadata:
        if hasattr(meta, "max_length"):
            return meta.max_length
    raise LookupError(name)


def _ids(content: Item | None, name: str) -> set[str]:
    items = (content or {}).get(name)
    return {i["id"] for i in items if isinstance(i, dict)} if isinstance(items, list) else set()


def _trim(items: list[Item], limit: int, known: set[str]) -> tuple[list[Item], int]:
    """At most `limit` items: what the merge added goes first, from the end."""
    over = len(items) - limit
    if over <= 0:
        return items, 0
    drop: set[int] = set()
    for fresh in (True, False):
        for index in range(len(items) - 1, -1, -1):
            if len(drop) == over:
                break
            if index not in drop and (items[index].get("id") not in known) == fresh:
                drop.add(index)
    return [item for index, item in enumerate(items) if index not in drop], over


def _size(value: Any) -> int:
    return len(json.dumps(value, separators=(",", ":"), ensure_ascii=False).encode())


def _fit_bytes(content: Item, rows: list[Item], known: set[str]) -> tuple[list[Item], int]:
    """Rows the merge added dropped from the end until the plan fits GANTT_BYTES again."""
    from app.domain.modules import GANTT_BYTES

    total = _size({**content, "rows": rows})
    if total <= GANTT_BYTES:
        return rows, 0
    out = list(rows)
    dropped = 0
    for index in range(len(out) - 1, -1, -1):
        if total <= GANTT_BYTES:
            break
        if out[index].get("id") in known:
            continue
        total -= _size(out[index]) + 1
        out.pop(index)
        dropped += 1
    return out, dropped


def mend(content: Item, previous: Item | None) -> tuple[Item, list[str]]:
    """The plan with every merge rule holding again, and a note per kind of fix."""
    rows, milestones, links = content.get("rows"), content.get("milestones"), content.get("links")
    if not all(isinstance(v, list) for v in (rows, milestones, links)):
        return content, []
    notes: list[str] = []

    rows, cut = _trim(rows, _limit("rows"), _ids(previous, "rows"))
    rows, over = _fit_bytes(content, rows, _ids(previous, "rows"))
    cut += over
    if cut:
        # One note a row: the room tells the people who added them how many did not fit.
        notes.extend(["gantt_rows_dropped"] * cut)
        kept = {row.get("id") for row in rows}
        rows = [
            {k: v for k, v in row.items() if k != "parent"}
            if row.get("parent") not in kept
            else row
            for row in rows
        ]
    milestones, cut = _trim(milestones, _limit("milestones"), _ids(previous, "milestones"))
    if cut:
        notes.append("gantt_milestones_dropped")

    parents = {row.get("parent") for row in rows}
    seen_stages: set[Any] = set()
    fixed: list[Item] = []
    for row in rows:
        stages = row.get("stages")
        if isinstance(stages, list) and all(isinstance(s, dict) for s in stages):
            # Two rows that each took a stage with the same id: the later one gets a new id.
            if any(s.get("id") in seen_stages for s in stages):
                stages = [
                    {**s, "id": uuid.uuid4().hex[:16]} if s.get("id") in seen_stages else s
                    for s in stages
                ]
                row = {**row, "stages": stages}
                notes.append("gantt_stage_renamed")
            seen_stages.update(s.get("id") for s in stages)
            # A leaf spans its stages; its dates and its stages may come from two edits.
            if stages and row.get("id") not in parents:
                span = (stages[0].get("start"), stages[-1].get("end"))
                if (row.get("start"), row.get("end")) != span:
                    row = {**row, "start": span[0], "end": span[1]}
                    notes.append("gantt_leaf_fitted")
        fixed.append(row)
    rows = fixed

    ids = {row.get("id") for row in rows}
    pairs: set[tuple[Any, Any]] = set()
    kept_links: list[Item] = []
    for link in links:
        if not isinstance(link, dict):
            continue
        pair = (link.get("from"), link.get("to"))
        if pair[0] not in ids or pair[1] not in ids or pair[0] == pair[1] or pair in pairs:
            notes.append("gantt_link_dropped")
            continue
        pairs.add(pair)
        kept_links.append(link)
    links, cut = _trim(kept_links, _limit("links"), _ids(previous, "links"))
    if cut:
        notes.append("gantt_links_dropped")
    return {**content, "rows": rows, "milestones": milestones, "links": links}, notes


def restore_bad(content: Item, previous: Item | None) -> tuple[Item, list[str]]:
    """Each row, milestone or line invalid on its own as it was before, or dropped when new."""
    notes: list[str] = []
    out = dict(content)
    for name, adapter in _LISTS.items():
        items = content.get(name)
        if not isinstance(items, list):
            continue
        was = {i.get("id"): i for i in (previous or {}).get(name) or [] if isinstance(i, dict)}
        kept: list[Item] = []
        for item in items:
            try:
                adapter.validate_python(item)
            except (ValidationError, ValueError, TypeError):
                item_id = item.get("id") if isinstance(item, dict) else None
                if item_id in was:
                    kept.append(was[item_id])
                    notes.append(f"gantt_{name}_restored")
                else:
                    notes.append(f"gantt_{name}_dropped")
                continue
            kept.append(item)
        out[name] = kept
    return out, notes
