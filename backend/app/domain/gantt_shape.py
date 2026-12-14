"""A Gantt's content as the live board keeps it: rows, milestones and lines as entries of their own.

Two people editing different rows then both keep their change (spec 063). The same split and
join as frontend/src/live/gantt-shape.ts, checked by gantt-shape.fixtures.json.
"""

from typing import Any

Item = dict[str, Any]
LISTS = ("rows", "milestones", "links")
MAX_DEPTH = 5


def _row_entry(value: Any) -> Item | None:
    if not isinstance(value, dict):
        return None
    place, body = value.get("place"), value.get("body")
    if not isinstance(place, dict) or not isinstance(body, dict):
        return None
    pos, parent = place.get("pos"), place.get("parent")
    if isinstance(pos, bool) or not isinstance(pos, int | float):
        return None
    if parent is not None and not isinstance(parent, str):
        return None
    return value


def _without_place(body: Item) -> Item:
    return {k: v for k, v in body.items() if k not in ("id", "parent")}


def _u16(item_id: str) -> bytes:
    """An id as the web app compares it: by UTF-16 code units, so both sides agree on ties."""
    return item_id.encode("utf-16-be", "surrogatepass")


def _items(value: Any) -> list[Item]:
    if not isinstance(value, dict):
        return []
    return [{**value[i], "id": i} for i in sorted(value, key=_u16) if isinstance(value[i], dict)]


def join(parts: Item) -> Item:
    """The content: rows depth first, siblings by position and then id.

    A row whose parent is gone, or that sits in a ring of parents, goes to the top level after
    the rest; a row deeper than five levels is lifted to the fifth. An entry of the wrong shape
    is left out.
    """
    source = parts.get("rows") if isinstance(parts.get("rows"), dict) else {}
    rows = {i: e for i, v in source.items() if (e := _row_entry(v)) is not None}

    def order(row_id: str) -> tuple[float, bytes]:
        return rows[row_id]["place"]["pos"], _u16(row_id)

    children: dict[str | None, list[str]] = {}
    for row_id, entry in rows.items():
        parent = entry["place"].get("parent")
        # A row whose parent is gone waits for the pass after the rest.
        if parent is None or parent in rows:
            children.setdefault(parent, []).append(row_id)
    for ids in children.values():
        ids.sort(key=order)
    out: list[Item] = []
    placed: set[str] = set()

    def walk(root: str) -> None:
        # A stack, not recursion: a forged chain of parents must not hit the recursion limit.
        stack: list[tuple[str, list[str]]] = [(root, [])]
        while stack:
            row_id, chain = stack.pop()
            if row_id in placed:
                continue
            placed.add(row_id)
            lifted = chain[: MAX_DEPTH - 1] if len(chain) >= MAX_DEPTH else chain
            row = {"id": row_id, **_without_place(rows[row_id]["body"])}
            if lifted:
                row["parent"] = lifted[-1]
            out.append(row)
            below = [*lifted, row_id]
            for child in reversed(children.get(row_id, [])):
                if child not in placed:
                    stack.append((child, below))

    for row_id in children.get(None, []):
        walk(row_id)
    # A row whose parent is gone first, so the rows under it keep it as their parent; then rings.
    for row_id in sorted(rows, key=order):
        parent = rows[row_id]["place"].get("parent")
        if row_id not in placed and parent is not None and parent not in rows:
            walk(row_id)
    for row_id in sorted(rows, key=order):
        if row_id not in placed:
            walk(row_id)
    plan = parts.get("plan") if isinstance(parts.get("plan"), dict) else {}
    return {
        **plan,
        "rows": out,
        "milestones": _items(parts.get("milestones")),
        "links": _items(parts.get("links")),
    }


def split(content: Item, before: dict[str, Any] | None = None) -> Item:
    """The parts of a content.

    A row keeps its position from `before` while it stays among the same siblings in the same
    order, so a save that keeps the order writes no positions and a move writes the moved rows.
    """
    before = before or {}
    plan = {k: v for k, v in content.items() if k not in LISTS}
    groups: dict[str | None, list[Item]] = {}
    for row in content.get("rows") or []:
        parent = row.get("parent") if isinstance(row.get("parent"), str) else None
        groups.setdefault(parent, []).append(row)
    rows: dict[str, Item] = {}
    for parent, siblings in groups.items():
        ids = [row["id"] for row in siblings]

        def known(row_id: str, parent: str | None = parent) -> float | None:
            was = _row_entry(before.get(row_id))
            return was["place"]["pos"] if was and was["place"].get("parent") == parent else None

        for row_id, row, pos in zip(ids, siblings, positions(ids, known), strict=True):
            place: Item = {"pos": pos} if parent is None else {"parent": parent, "pos": pos}
            rows[row_id] = {"place": place, "body": _without_place(row)}

    def by_id(items: list[Item]) -> dict[str, Item]:
        return {item["id"]: {k: v for k, v in item.items() if k != "id"} for item in items}

    return {
        "plan": plan,
        "rows": rows,
        "milestones": by_id(content.get("milestones") or []),
        "links": by_id(content.get("links") or []),
    }


def positions(ids: list[str], known: Any) -> list[float]:
    """Positions for siblings in this order: the longest rising run of known positions stays,
    the others go between their kept neighbours."""

    def less(a: int, b: int) -> bool:
        pa, pb = known(ids[a]), known(ids[b])
        return pa < pb or (pa == pb and _u16(ids[a]) < _u16(ids[b]))

    # Longest rising run by patience sorting; `tails[k]` ends the best run of length k + 1.
    tails: list[int] = []
    back = [-1] * len(ids)
    for index, row_id in enumerate(ids):
        if known(row_id) is None:
            continue
        lo, hi = 0, len(tails)
        while lo < hi:
            mid = (lo + hi) >> 1
            if less(tails[mid], index):
                lo = mid + 1
            else:
                hi = mid
        back[index] = tails[lo - 1] if lo > 0 else -1
        if lo == len(tails):
            tails.append(index)
        else:
            tails[lo] = index
    kept: set[int] = set()
    at = tails[-1] if tails else -1
    while at != -1:
        kept.add(at)
        at = back[at]
    out: list[float] = [known(row_id) if i in kept else 0.0 for i, row_id in enumerate(ids)]
    index = 0
    while index < len(ids):
        if index in kept:
            index += 1
            continue
        end = index
        while end < len(ids) and end not in kept:
            end += 1
        low = out[index - 1] if index > 0 else None
        high = out[end] if end < len(ids) else None
        count = end - index
        for i in range(count):
            if low is None:
                out[index + i] = i if high is None else high - (count - i)
            else:
                out[index + i] = (
                    low + 1 + i if high is None else low + (high - low) * (i + 1) / (count + 1)
                )
        index = end
    # Equal neighbours or a gap worn down to nothing leave no room: the siblings are numbered
    # again, and every place that changed is written.
    ordered = all(
        out[i] < out[i + 1] or (out[i] == out[i + 1] and _u16(ids[i]) < _u16(ids[i + 1]))
        for i in range(len(ids) - 1)
    )
    return out if ordered else [float(i) for i in range(len(ids))]
