"""Seed bench boards with one Gantt each: `200x3` is 200 rows with 3 stages on every leaf.

A parent every 10 rows, two people on each stage, Planning on, 400 lines on plans of 1000 rows.
Stdlib only: `python seed.py --base http://localhost:3000 --password <admin> 200x3 1000x12`.
"""

import argparse
import datetime as dt
import http.cookiejar
import json
import urllib.error
import urllib.request

START = dt.date(2026, 10, 1)
LINES_AT = 1000
LINES = 400


def client(base: str):
    opener = urllib.request.build_opener(
        urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar())
    )

    def call(method: str, path: str, body: dict | None = None):
        request = urllib.request.Request(
            base + path,
            data=json.dumps(body).encode() if body is not None else None,
            method=method,
            headers={"content-type": "application/json"},
        )
        try:
            with opener.open(request, timeout=120) as response:
                raw = response.read()
                return response.status, json.loads(raw) if raw else None
        except urllib.error.HTTPError as error:
            return error.code, error.read()[:400].decode()

    return call


def day(n: int) -> str:
    return (START + dt.timedelta(days=n)).isoformat()


def gantt(rows_count: int, stages: int, types: list[str], people: list[str]) -> dict:
    rows, leaves = [], []
    parent = None
    for i in range(rows_count):
        if i % 10 == 0:
            parent = f"p{i}"
            rows.append(
                {"id": parent, "title": f"Epic {i // 10}", "start": day(0), "end": day(200)}
            )
            continue
        off = (i * 7) % 120
        row = {
            "id": f"r{i}",
            "title": f"Task {i} of the plan",
            "parent": parent,
            "start": day(off),
            "end": day(off + max(stages * 5 - 1, 4)),
        }
        if stages:
            row["stages"] = [
                {
                    "id": f"s{i}_{k}",
                    "type": types[k % len(types)],
                    "start": day(off + k * 5),
                    "end": day(off + k * 5 + 4),
                    "people": [people[(i + k) % len(people)], people[(i + k + 5) % len(people)]],
                }
                for k in range(stages)
            ]
        rows.append(row)
        leaves.append(row["id"])
    links = []
    if rows_count >= LINES_AT:
        links = [
            {"id": f"l{n}", "from": leaves[n * 2], "to": leaves[n * 2 + 1]} for n in range(LINES)
        ]
    return {
        "start": day(0),
        "end": "2027-06-30",
        "scale": "week",
        "labelWidth": 240,
        "rows": rows,
        "milestones": [],
        "links": links,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://localhost:3000")
    parser.add_argument("--username", default="admin")
    parser.add_argument("--password", required=True)
    parser.add_argument("plans", nargs="+", help="rows x stages, such as 1000x3")
    args = parser.parse_args()
    call = client(args.base)
    status, _ = call(
        "POST", "/api/auth/login", {"username": args.username, "password": args.password}
    )
    if status != 204:
        raise SystemExit(f"sign in failed: {status}")
    call("PATCH", "/api/planning", {"enabled": True})
    planning = call("GET", "/api/planning")[1]
    types = [t["id"] for t in planning.get("types", [])]
    for i in range(len(types), 4):
        types.append(
            call("POST", "/api/planning/types", {"name": f"Type {i}", "hue": i * 80})[1]["id"]
        )
    people = [p["id"] for p in planning.get("people", [])]
    for i in range(len(people), 12):
        people.append(call("POST", "/api/planning/people", {"name": f"Person {i}"})[1]["id"])

    boards = {}
    for name in args.plans:
        rows_count, stages = (int(n) for n in name.split("x"))
        content = gantt(rows_count, stages, types, people)
        board = call("POST", "/api/boards", {"name": f"gantt {name}"})[1]
        version = call("GET", f"/api/boards/{board['id']}")[1]["version"]
        node = {
            "id": "gantt",
            "type": "module",
            "position": {"x": 0, "y": 0},
            "width": 1400,
            "height": 900,
            "data": {"kind": "gantt", "content": content},
        }
        status, out = call(
            "PUT",
            f"/api/boards/{board['id']}",
            {"version": version, "doc": {"nodes": [node], "edges": []}},
        )
        if status != 200:
            raise SystemExit(f"{name}: {status} {out}")
        boards[name] = board["id"]
        size = len(json.dumps(content, separators=(",", ":"), ensure_ascii=False).encode())
        print(f"{name}: {size / 1024:.0f} KB", flush=True)
    # bench.mjs takes this line as its argument.
    print(json.dumps(boards))


if __name__ == "__main__":
    main()
