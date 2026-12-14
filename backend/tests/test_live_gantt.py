"""A Gantt in the shared document keeps a row per entry, so edits of two rows merge (spec 063)."""

import copy
import dataclasses
from collections.abc import Callable
from typing import Any

from pycrdt import Map

from app.domain.boards import BoardDoc, check_doc
from app.domain.live import LiveDoc
from app.domain.modules import content_bytes


def row(row_id: str, **extra: Any) -> dict:
    return {"id": row_id, "title": row_id, "start": "2026-10-05", "end": "2026-10-09", **extra}


def plan(rows: list[dict], links: list[dict] | None = None) -> dict:
    return {
        "start": "2026-10-01",
        "end": "2026-12-31",
        "scale": "week",
        "labelWidth": 160,
        "rows": rows,
        "milestones": [],
        "links": links or [],
    }


def gantt(content: dict) -> BoardDoc:
    node = {
        "id": "g",
        "type": "module",
        "position": {"x": 0, "y": 0},
        "data": {"kind": "gantt", "content": content},
    }
    return BoardDoc.model_validate({"nodes": [node], "edges": []})


def content_of(doc: BoardDoc) -> dict:
    return doc.model_dump(mode="json", exclude_none=True)["nodes"][0]["data"]["content"]


def edit(live: LiveDoc, change: Callable[[dict], None]) -> None:
    nodes, edges = live.read()
    nodes = copy.deepcopy(nodes)
    change(nodes["g"]["data"]["content"])
    live.write(nodes, edges, origin="tab")


def merge(start: BoardDoc, *changes: Callable[[dict], None]) -> tuple[BoardDoc, list[str]]:
    """Each change made by a tab of its own on the same start, then all merged on the server."""
    server = LiveDoc()
    server.apply_json(start)
    server.repair(start)
    tabs = [LiveDoc(server.state()) for _ in changes]
    for tab, change in zip(tabs, changes, strict=True):
        edit(tab, change)
    for tab in tabs:
        server.doc.apply_update(tab.state())
    merged, notes = server.repair(start)
    check_doc(merged)
    again, more = server.repair(merged)
    assert more == [] and content_of(again) == content_of(merged)
    return merged, notes


def by_id(content: dict) -> dict[str, dict]:
    return {r["id"]: r for r in content["rows"]}


def test_a_plan_comes_back_as_it_went_in():
    start = gantt(
        plan([row("a"), row("b", parent="a"), row("c")], [{"id": "l", "from": "b", "to": "c"}])
    )
    live = LiveDoc()
    live.apply_json(start)
    data = live.doc["nodes"]["g"]["data"]
    assert "content" not in data and isinstance(data["rows"], Map)
    merged, notes = live.repair(start)
    assert notes == [] and content_of(merged) == content_of(start)
    assert content_of(live.repair(merged)[0]) == content_of(LiveDoc(live.state()).repair(start)[0])


def test_an_edit_of_one_row_sends_that_row():
    start = gantt(plan([row(f"r{i}", title="a fairly long title " * 5) for i in range(100)]))
    server = LiveDoc()
    server.apply_json(start)
    tab = LiveDoc(server.state())
    seen = tab.doc.get_state()
    edit(tab, lambda c: c["rows"][50].update(title="renamed"))
    update = tab.doc.get_update(seen)
    assert 0 < len(update) < 400


def test_two_people_editing_different_rows_both_keep_their_change():
    start = gantt(plan([row("a"), row("b")]))
    merged, notes = merge(
        start,
        lambda c: c["rows"][0].update(title="Ann's"),
        lambda c: c["rows"][1].update(end="2026-10-20"),
    )
    rows = by_id(content_of(merged))
    assert rows["a"]["title"] == "Ann's" and rows["b"]["end"] == "2026-10-20"
    assert notes == []


def test_a_move_and_a_date_change_of_one_row_both_stay():
    start = gantt(plan([row("a"), row("b"), row("c")]))

    def move(content: dict) -> None:
        content["rows"] = [content["rows"][2], *content["rows"][:2]]

    merged, _ = merge(start, move, lambda c: c["rows"][2].update(end="2026-10-30"))
    content = content_of(merged)
    assert [r["id"] for r in content["rows"]] == ["c", "a", "b"]
    assert content["rows"][0]["end"] == "2026-10-30"


def test_two_people_moving_different_rows_both_keep_their_move():
    start = gantt(plan([row("a"), row("b"), row("c"), row("d")]))

    def a_last(content: dict) -> None:
        content["rows"] = [*content["rows"][1:], content["rows"][0]]

    def d_under_c(content: dict) -> None:
        content["rows"][3]["parent"] = "c"

    merged, _ = merge(start, a_last, d_under_c)
    content = content_of(merged)
    assert [r["id"] for r in content["rows"]] == ["b", "c", "d", "a"]
    assert by_id(content)["d"]["parent"] == "c"


def test_a_row_put_under_a_row_someone_removed_goes_to_the_top_level_at_the_end():
    start = gantt(plan([row("p"), row("a"), row("b")]))

    def remove_p(content: dict) -> None:
        content["rows"] = content["rows"][1:]

    def b_under_p(content: dict) -> None:
        content["rows"] = [content["rows"][0], content["rows"][2], content["rows"][1]]
        content["rows"][1]["parent"] = "p"

    merged, _ = merge(start, remove_p, b_under_p)
    rows = content_of(merged)["rows"]
    assert [r["id"] for r in rows] == ["a", "b"] and "parent" not in rows[1]


def test_a_leaf_whose_dates_and_stages_come_from_two_edits_spans_its_stages():
    stage = {"id": "s1", "type": "", "start": "2026-11-02", "end": "2026-11-06", "people": []}
    start = gantt(plan([row("x", stages=[stage]), row("y", parent="x")]))

    def y_out(content: dict) -> None:
        content["rows"][1].pop("parent")
        content["rows"][0].update(start="2026-11-02", end="2026-11-06")

    merged, notes = merge(start, y_out, lambda c: c["rows"][0].update(title="renamed"))
    x = by_id(content_of(merged))["x"]
    assert (x["start"], x["end"]) == ("2026-11-02", "2026-11-06")


def test_lines_to_a_removed_row_and_twice_between_the_same_rows_are_dropped():
    start = gantt(plan([row("a"), row("b"), row("c")]))

    def remove_b(content: dict) -> None:
        content["rows"] = [content["rows"][0], content["rows"][2]]

    def lines(content: dict) -> None:
        content["links"] = [
            {"id": "l1", "from": "a", "to": "b"},
            {"id": "l2", "from": "a", "to": "c"},
        ]

    def same_line(content: dict) -> None:
        content["links"] = [{"id": "l3", "from": "a", "to": "c"}]

    merged, notes = merge(start, remove_b, lines, same_line)
    assert content_of(merged)["links"] == [{"id": "l2", "from": "a", "to": "c"}]
    assert "gantt_link_dropped" in notes


def test_two_stages_with_one_id_from_two_rows_get_two_ids():
    def stage(day: str) -> dict:
        return {"id": "s9", "type": "", "start": day, "end": day, "people": []}

    start = gantt(plan([row("a"), row("b")]))
    merged, notes = merge(
        start,
        lambda c: c["rows"][0].update(
            start="2026-10-05", end="2026-10-05", stages=[stage("2026-10-05")]
        ),
        lambda c: c["rows"][1].update(
            start="2026-10-06", end="2026-10-06", stages=[stage("2026-10-06")]
        ),
    )
    rows = by_id(content_of(merged))
    assert rows["a"]["stages"][0]["id"] == "s9" and rows["b"]["stages"][0]["id"] != "s9"
    assert "gantt_stage_renamed" in notes


def test_rows_over_the_limit_are_the_ones_just_added():
    start = gantt(plan([row(f"r{i}") for i in range(997)]))

    def add(prefix: str) -> Callable[[dict], None]:
        return lambda c: c["rows"].extend(row(f"{prefix}{i}") for i in range(3))

    merged, notes = merge(start, add("ann"), add("bob"))
    ids = [r["id"] for r in content_of(merged)["rows"]]
    assert len(ids) == 1000 and ids[:997] == [f"r{i}" for i in range(997)]
    assert "gantt_rows_dropped" in notes


def test_a_broken_row_goes_back_alone_and_the_other_edits_stay():
    start = gantt(plan([row("a"), row("b")]))
    merged, notes = merge(
        start,
        lambda c: c["rows"][0].update(title="Ann's"),
        lambda c: c["rows"][1].update(title="x" * 300),
    )
    assert [r["title"] for r in content_of(merged)["rows"]] == ["Ann's", "b"]
    assert notes == ["gantt_rows_restored"]


def test_a_line_to_a_broken_new_row_goes_with_it_and_the_other_edits_stay():
    start = gantt(plan([row("a"), row("b")]))
    merged, _ = merge(
        start,
        lambda c: c["rows"][1].update(title="Bob's"),
        lambda c: (
            c["rows"].append(row("c", title="x" * 300)),
            c["links"].append({"id": "l", "from": "a", "to": "c"}),
        ),
    )
    content = content_of(merged)
    assert [r["title"] for r in content["rows"]] == ["a", "Bob's"]
    assert content["links"] == []


def test_a_stage_with_a_broken_id_goes_back_and_the_other_edits_stay():
    stage = {"id": "s", "type": "t", "start": "2026-10-05", "end": "2026-10-09"}
    start = gantt(plan([row("a"), row("b", stages=[stage])]))
    merged, notes = merge(
        start,
        lambda c: c["rows"][0].update(title="Ann's"),
        lambda c: c["rows"][1].update(stages=[{**stage, "id": ["s"]}]),
    )
    content = content_of(merged)
    assert content["rows"][0]["title"] == "Ann's"
    assert content["rows"][1]["stages"][0]["id"] == "s"
    assert "gantt_rows_restored" in notes


def test_two_edits_that_overflow_together_keep_the_first_and_take_back_the_later(monkeypatch):
    from app.domain import modules

    start = gantt(plan([row("a"), row("b")]))
    limit = content_bytes(content_of(start)) + 100
    monkeypatch.setattr(modules, "GANTT_BYTES", limit)
    monkeypatch.setitem(
        modules.MODULES, "gantt", dataclasses.replace(modules.MODULES["gantt"], max_bytes=limit)
    )
    merged, _ = merge(
        start,
        lambda c: c["rows"][0].update(title="a" * 61),
        lambda c: c["rows"][1].update(title="b" * 61),
    )
    assert [r["title"] for r in content_of(merged)["rows"]] == ["a" * 61, "b"]


def test_a_gantt_kept_as_one_value_is_split_wherever_it_comes_from():
    start = gantt(plan([row("a"), row("b", parent="a")]))
    old = LiveDoc()
    node = start.model_dump(mode="json", exclude_none=True)["nodes"][0]
    with old.doc.transaction():
        old.doc["nodes"]["g"] = Map(
            {
                "type": "module",
                "place": {"x": 0, "y": 0},
                "size": {},
                "order": 0,
                "data": Map(node["data"]),
            }
        )
    live = LiveDoc(old.state())
    assert live.split_gantts()
    data = live.doc["nodes"]["g"]["data"]
    assert "content" not in data and set(data["rows"].keys()) == {"a", "b"}
    assert content_of(live.repair(start)[0]) == content_of(start)
    assert not live.split_gantts()


def test_rows_under_a_row_that_is_gone_go_last_at_the_top_level_and_keep_the_tree_valid():
    from app.domain.modules.gantt_mend import mend

    content = plan([row("p"), row("g", parent="gone"), row("h", parent="g"), row("d", parent="p")])
    fixed, _ = mend(content, None)
    assert [(r["id"], r.get("parent")) for r in fixed["rows"]] == [
        ("p", None),
        ("d", "p"),
        ("g", None),
        ("h", "g"),
    ]


def test_a_row_given_back_its_old_body_keeps_the_place_it_was_moved_to():
    from app.domain.modules.gantt_mend import restore_bad

    before = plan([row("a"), row("p"), row("c", parent="p")])
    now = plan([row("a"), row("c", title="x" * 300), row("p")])
    fixed, notes = restore_bad(now, before)
    assert [(r["id"], r.get("parent"), r["title"]) for r in fixed["rows"]] == [
        ("a", None, "a"),
        ("c", None, "c"),
        ("p", None, "p"),
    ]
    assert notes == ["gantt_rows_restored"]
