import json
from pathlib import Path

import pytest

from app.domain import gantt_shape

CASES = json.loads(
    (Path(__file__).parents[2] / "frontend/src/live/gantt-shape.fixtures.json").read_text()
)


# The web app splits and joins the same way (frontend/src/live/gantt-shape.ts).
@pytest.mark.parametrize("case", CASES["join"], ids=lambda case: case["name"])
def test_join(case):
    assert gantt_shape.join(case["parts"]) == case["content"]


@pytest.mark.parametrize("case", CASES["split"], ids=lambda case: case["name"])
def test_split(case):
    assert gantt_shape.split(case["content"], case["before"]) == case["parts"]


def test_round_trip():
    content = CASES["join"][0]["content"]
    assert gantt_shape.join(gantt_shape.split(content)) == content
