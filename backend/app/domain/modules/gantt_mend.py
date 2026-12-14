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


def _id(value: Any) -> str | None:
    """An id fit for a set: a broken one (a list, a dict) is left for validation to reject."""
    return value if isinstance(value, str) else None


def _ids(content: Item | None, name: str) -> set[str]:
    items = (content or {}).get(name)
    if not isinstance(items, list):
        return set()
    return {i["id"] for i in items if isinstance(i, dict) and _id(i.get("id")) is not None}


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
            if index not in drop and (_id(items[index].get("id")) not in known) == fresh:
                drop.add(index)
    return [item for index, item in enumerate(items) if index not in drop], over


def _size(value: Any) -> int:
    return len(json.dumps(value, separators=(",", ":"), ensure_ascii=False).encode())


# What storing adds to a row without it: `,"collapsed":false`.
_COLLAPSED = len(',"collapsed":false')


def _row_size(row: Item) -> int:
    return _size(row) + (0 if "collapsed" in row else _COLLAPSED)


def _fit_bytes(
    content: Item, rows: list[Item], previous: dict[str, Item]
) -> tuple[list[Item], int, int]:
    """The plan within GANTT_BYTES as stored: rows the merge added dropped from the end, then
    edits of older rows taken back from the end; with the counts of both."""
    from app.domain.modules import GANTT_BYTES

    total = _size({**content, "rows": rows}) + sum(_COLLAPSED for r in rows if "collapsed" not in r)
    if total <= GANTT_BYTES:
        return rows, 0, 0
    out = list(rows)
    dropped = 0
    for index in range(len(out) - 1, -1, -1):
        if total <= GANTT_BYTES:
            break
        if _id(out[index].get("id")) in previous:
            continue
        total -= _row_size(out[index]) + 1
        out.pop(index)
        dropped += 1
    # Two edits that each fit can overflow together: the later rows get their old bodies back.
    restored = 0
    for index in range(len(out) - 1, -1, -1):
        if total <= GANTT_BYTES:
            break
        was = previous.get(_id(out[index].get("id")) or "")
        if was is None or was == out[index]:
            continue
        back = _placed(was, out[index])
        total += _row_size(back) - _row_size(out[index])
        out[index] = back
        restored += 1
    return out, dropped, restored


def _placed(was: Item, now: Item) -> Item:
    """The old body of a row in the place the merge gave it: a move made meanwhile stays."""
    body = {k: v for k, v in was.items() if k != "parent"}
    if "parent" not in now:
        parent = None
    elif _id(now["parent"]) is not None:
        parent = now["parent"]
    else:
        parent = was.get("parent")
    return body if parent is None else {**body, "parent": parent}


def _orphans_last(rows: list[Item]) -> list[Item]:
    """Depth first again, a row whose parent is gone moved to the top level after the rest
    with the rows under it."""
    present = {_id(row.get("id")) for row in rows} - {None}
    children: dict[str | None, list[Item]] = {}
    tops: list[Item] = []
    later: list[Item] = []
    for row in rows:
        parent = _id(row.get("parent"))
        if parent is None:
            tops.append(row)
        elif parent in present:
            children.setdefault(parent, []).append(row)
        else:
            later.append({k: v for k, v in row.items() if k != "parent"})
    out: list[Item] = []
    stack = list(reversed(tops + later))
    while stack:
        row = stack.pop()
        out.append(row)
        stack.extend(reversed(children.get(_id(row.get("id")), [])))
    return out


def mend(content: Item, previous: Item | None) -> tuple[Item, list[str]]:
    """The plan with every merge rule holding again, and a note per kind of fix."""
    rows, milestones, links = content.get("rows"), content.get("milestones"), content.get("links")
    if not all(isinstance(v, list) for v in (rows, milestones, links)):
        return content, []
    notes: list[str] = []

    rows, cut = _trim(rows, _limit("rows"), _ids(previous, "rows"))
    before = {
        r["id"]: r
        for r in (previous or {}).get("rows") or []
        if isinstance(r, dict) and _id(r.get("id")) is not None
    }
    # Lines and milestones over their own caps go first: they must not cost a row its bytes.
    milestones, cut_milestones = _trim(
        milestones, _limit("milestones"), _ids(previous, "milestones")
    )
    if cut_milestones:
        notes.append("gantt_milestones_dropped")
    capped, _ = _trim(links, _limit("links"), _ids(previous, "links"))
    sized = {**content, "milestones": milestones, "links": capped}
    rows, over, restored = _fit_bytes(sized, rows, before)
    notes.extend(["gantt_rows_restored"] * restored)
    cut += over
    if cut:
        # One note a row: the room tells the people who added them how many did not fit.
        notes.extend(["gantt_rows_dropped"] * cut)
    present = {_id(row.get("id")) for row in rows}
    if any(_id(row.get("parent")) not in present | {None} for row in rows):
        rows = _orphans_last(rows)

    parents = {_id(row.get("parent")) for row in rows}
    seen_stages: set[str] = set()
    fixed: list[Item] = []
    for row in rows:
        stages = row.get("stages")
        if isinstance(stages, list) and all(isinstance(s, dict) for s in stages):
            # Two rows that each took a stage with the same id: the later one gets a new id.
            if any(_id(s.get("id")) in seen_stages for s in stages):
                stages = [
                    {**s, "id": uuid.uuid4().hex[:16]} if _id(s.get("id")) in seen_stages else s
                    for s in stages
                ]
                row = {**row, "stages": stages}
                notes.append("gantt_stage_renamed")
            seen_stages.update(i for s in stages if (i := _id(s.get("id"))) is not None)
            # A leaf spans its stages; its dates and its stages may come from two edits.
            if stages and _id(row.get("id")) not in parents:
                span = (stages[0].get("start"), stages[-1].get("end"))
                if (row.get("start"), row.get("end")) != span:
                    row = {**row, "start": span[0], "end": span[1]}
                    notes.append("gantt_leaf_fitted")
        fixed.append(row)
    rows = fixed

    ids = {i for row in rows if (i := _id(row.get("id"))) is not None}
    pairs: set[tuple[Any, Any]] = set()
    kept_links: list[Item] = []
    for link in links:
        if not isinstance(link, dict):
            continue
        pair = (_id(link.get("from")), _id(link.get("to")))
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
        was = {
            i["id"]: i
            for i in (previous or {}).get(name) or []
            if isinstance(i, dict) and _id(i.get("id")) is not None
        }
        kept: list[Item] = []
        for item in items:
            try:
                adapter.validate_python(item)
            except (ValidationError, ValueError, TypeError):
                item_id = _id(item.get("id")) if isinstance(item, dict) else None
                if item_id in was:
                    old = was[item_id]
                    kept.append(_placed(old, item) if name == "rows" else old)
                    notes.append(f"gantt_{name}_restored")
                else:
                    notes.append(f"gantt_{name}_dropped")
                continue
            kept.append(item)
        out[name] = kept
    return out, notes
