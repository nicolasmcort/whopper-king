from contextlib import contextmanager
from typing import Iterator

import psycopg

from .config import get_settings


@contextmanager
def get_conn() -> Iterator[psycopg.Connection]:
    settings = get_settings()
    if not settings.database_url:
        raise RuntimeError("DATABASE_URL no configurada")
    with psycopg.connect(settings.database_url, connect_timeout=10) as conn:
        yield conn


def ping_db() -> dict[str, str]:
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("select 1")
            cur.fetchone()
    return {"database": "ok"}
