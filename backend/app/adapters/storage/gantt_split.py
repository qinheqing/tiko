"""Splits every stored Gantt into a row per entry of the live state, once (spec 063).

The saved JSON of a board and its copies keep the joined plan and do not change; only the CRDT
state does, without a new version or updated time. Every process may call it at start.
"""

import logging

from app.adapters.storage.postgres import Database
from app.domain.live import LiveDoc
from app.domain.tasks import now_iso

log = logging.getLogger(__name__)

MARK = "gantt_rows_split"
_LOCK = "gantt rows split"


def split_once(db: Database) -> int:
    """Returns how many boards were split; 0 once it has run."""
    with db.jobs() as conn:
        conn.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))", (_LOCK,))
        if conn.execute("SELECT 1 FROM server_settings WHERE key = %s", (MARK,)).fetchone():
            return 0
        ids = [
            row["id"]
            for row in conn.execute(
                "SELECT id FROM boards WHERE ydoc IS NOT NULL"
                " AND jsonb_path_exists(doc, '$.nodes[*].data.kind ? (@ == \"gantt\")')"
            )
        ]
        split = 0
        for board_id in ids:
            state = conn.execute("SELECT ydoc FROM boards WHERE id = %s", (board_id,)).fetchone()
            try:
                live = LiveDoc(state["ydoc"])
                if not live.split_gantts():
                    continue
                new = live.state()
            except Exception:
                # A room without a state builds it from the JSON, which is the saved board.
                log.exception("board %s: live state unreadable, rebuilt on next open", board_id)
                new = None
            conn.execute("UPDATE boards SET ydoc = %s WHERE id = %s", (new, board_id))
            split += 1
        conn.execute("INSERT INTO server_settings (key, value) VALUES (%s, %s)", (MARK, now_iso()))
    if split:
        log.info("gantt: %d boards split into rows", split)
    return split
