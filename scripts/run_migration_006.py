"""Aplica 006_parciales_hito.sql contra DATABASE_URL."""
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

    sql = (ROOT / "api/migrations/006_parciales_hito.sql").read_text(encoding="utf-8")
    # execute whole script
    conn = psycopg2.connect(load_url())
    conn.autocommit = True
    cur = conn.cursor()
    cur.execute(sql)
    print("006 applied")
    cur.execute(
        """
        select count(*) from historial_precio;
        """
    )
    print("historial_precio rows", cur.fetchone()[0])
    cur.execute("select count(*) from information_schema.columns where table_name='insumo' and column_name='costo_unitario'")
    print("costo_unitario col", cur.fetchone()[0])
    cur.close()
    conn.close()


if __name__ == "__main__":
    main()
