"""
Cassandra/Scylla session and message persistence.
Messages: partition chat_id, cluster message_id (TIMEUUID).
"""

from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from uuid import UUID, uuid1

from cassandra.cluster import Cluster
from cassandra.query import SimpleStatement
from django.conf import settings

logger = logging.getLogger(__name__)

_session = None
_cluster = None


def get_session():
    global _session, _cluster
    if _session is not None:
        return _session
    hosts = getattr(settings, "SCYLLA_HOSTS", None) or ["127.0.0.1"]
    port = getattr(settings, "SCYLLA_PORT", 9042)
    keyspace = getattr(settings, "SCYLLA_KEYSPACE", "yamax")
    try:
        _cluster = Cluster(hosts, port=port, connect_timeout=10)
        _session = _cluster.connect(keyspace)
    except Exception as e:
        logger.warning("Scylla connection failed: %s", e)
        raise
    return _session


def ensure_session_optional():
    """Return session or None if cluster unavailable (dev without Docker)."""
    try:
        return get_session()
    except Exception:
        return None


CREATE_KEYSPACE_CQL = """
CREATE KEYSPACE IF NOT EXISTS {keyspace}
WITH replication = {{'class': 'SimpleStrategy', 'replication_factor': 1}};
"""

CREATE_MESSAGES_CQL = """
CREATE TABLE IF NOT EXISTS {keyspace}.messages (
    chat_id uuid,
    message_id timeuuid,
    user_id bigint,
    body text,
    mentions_json text,
    created_at timestamp,
    PRIMARY KEY (chat_id, message_id)
) WITH CLUSTERING ORDER BY (message_id DESC);
"""


def bootstrap_schema() -> None:
    """Create keyspace and messages table (no keyspace on cluster session)."""
    from cassandra.cluster import Cluster as _Cluster

    hosts = getattr(settings, "SCYLLA_HOSTS", None) or ["127.0.0.1"]
    port = getattr(settings, "SCYLLA_PORT", 9042)
    keyspace = getattr(settings, "SCYLLA_KEYSPACE", "yamax")
    cluster = _Cluster(hosts, port=port, connect_timeout=30)
    session = cluster.connect()
    session.execute(SimpleStatement(CREATE_KEYSPACE_CQL.format(keyspace=keyspace)))
    session.execute(SimpleStatement(CREATE_MESSAGES_CQL.format(keyspace=keyspace)))
    session.shutdown()
    cluster.shutdown()
    global _session, _cluster
    _session = None
    _cluster = None


def init_schema(session, keyspace: str) -> None:
    session.execute(SimpleStatement(CREATE_KEYSPACE_CQL.format(keyspace=keyspace)))
    session.set_keyspace(keyspace)
    session.execute(SimpleStatement(CREATE_MESSAGES_CQL.format(keyspace=keyspace)))


def insert_message(
    chat_id: UUID,
    user_id: int,
    body: str,
    mentions: List[str],
) -> UUID:
    """Insert one message; returns timeuuid for message_id."""
    session = get_session()
    mid = uuid1()
    mentions_json = json.dumps(mentions, ensure_ascii=False)
    now = datetime.now(timezone.utc)
    session.execute(
        """
        INSERT INTO messages (chat_id, message_id, user_id, body, mentions_json, created_at)
        VALUES (%s, %s, %s, %s, %s, %s)
        """,
        (chat_id, mid, user_id, body, mentions_json, now),
    )
    return mid


def delete_message(chat_id: UUID, message_id: UUID) -> None:
    """Best-effort delete of a single message row."""
    session = get_session()
    session.execute(
        "DELETE FROM messages WHERE chat_id = %s AND message_id = %s",
        (chat_id, message_id),
    )


def delete_chat_messages(chat_id: UUID) -> None:
    """Best-effort delete of all messages for a chat partition."""
    session = get_session()
    session.execute(
        "DELETE FROM messages WHERE chat_id = %s",
        (chat_id,),
    )


def fetch_message(chat_id: UUID, message_id: UUID) -> Optional[Dict[str, Any]]:
    """Fetch a single message row (for permission checks)."""
    session = get_session()
    rows = session.execute(
        """
        SELECT chat_id, message_id, user_id, body, mentions_json, created_at
        FROM messages
        WHERE chat_id = %s AND message_id = %s
        """,
        (chat_id, message_id),
    )
    for r in rows:
        return {
            "chat_id": str(r.chat_id),
            "message_id": str(r.message_id),
            "user_id": r.user_id,
            "body": r.body,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
    return None


def fetch_messages(
    chat_id: UUID,
    limit: int = 50,
    before_message_id: Optional[UUID] = None,
) -> List[Dict[str, Any]]:
    session = get_session()
    if before_message_id:
        rows = session.execute(
            """
            SELECT chat_id, message_id, user_id, body, mentions_json, created_at
            FROM messages
            WHERE chat_id = %s AND message_id < %s
            LIMIT %s
            """,
            (chat_id, before_message_id, limit),
        )
    else:
        rows = session.execute(
            """
            SELECT chat_id, message_id, user_id, body, mentions_json, created_at
            FROM messages
            WHERE chat_id = %s
            LIMIT %s
            """,
            (chat_id, limit),
        )
    out = []
    for r in rows:
        mentions_raw = r.mentions_json or "[]"
        try:
            mention_list = json.loads(mentions_raw)
        except json.JSONDecodeError:
            mention_list = []
        out.append(
            {
                "chat_id": str(r.chat_id),
                "message_id": str(r.message_id),
                "user_id": r.user_id,
                "body": r.body,
                "mentions": mention_list,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
        )
    return out
