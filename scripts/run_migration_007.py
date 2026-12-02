"""Aplica 007_hu009_stock_descontado.sql contra DATABASE_URL."""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def load_url() -> str:
    for name in (".env.local", ".env"):
        p = ROOT / name
        if not p.exists():
            continue
        for line in p.read_text(encoding="utf-8").splitlines():
            if line.startswith("DATABASE_URL="):
                return line.split("=", 1)[1].strip().strip('"').strip("'")
    raise SystemExit("DATABASE_URL missing")


def main() -> None:
    try:
        import psycopg2
    except ImportError:
        subprocess.check_call([sys.executable, "-m", "pip", "install", "psycopg2-binary", "-q"])
        import psycopg2

    sql = (ROOT / "api/migrations/007_hu009_stock_descontado.sql").read_text(encoding="utf-8")
    conn = psycopg2.connect(load_url())
    conn.autocommit = True
    cur = conn.cursor()
    cur.execute(sql)
    cur.execute(
        """
        select count(*) from information_schema.columns
        where table_name='pedido' and column_name='stock_descontado'
        """
    )
    print("007 applied · stock_descontado col", cur.fetchone()[0])
    cur.close()
    conn.close()


if __name__ == "__main__":
    main()
