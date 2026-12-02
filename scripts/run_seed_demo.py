"""Aplica api/migrations/005_seed_demo.sql contra DATABASE_URL (.env.local)."""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def load_database_url() -> str:
    for name in (".env.local", ".env"):
        path = ROOT / name
        if not path.exists():
            continue
        for line in path.read_text(encoding="utf-8").splitlines():
            if line.startswith("DATABASE_URL="):
                return line.split("=", 1)[1].strip().strip('"').strip("'")
    raise SystemExit("DATABASE_URL no encontrado")


def main() -> None:
    parts_path = ROOT / "_seed_parts.json"
    if not parts_path.exists():
        subprocess.check_call([sys.executable, str(ROOT / "scripts" / "split_seed_sql.py")], cwd=ROOT)
    parts = json.loads(parts_path.read_text(encoding="utf-8"))

    try:
        import psycopg2
    except ImportError:
        subprocess.check_call([sys.executable, "-m", "pip", "install", "psycopg2-binary", "-q"])
        import psycopg2

    url = load_database_url()
    conn = psycopg2.connect(url)
    conn.autocommit = False
    cur = conn.cursor()
    try:
        for i, stmt in enumerate(parts):
            cur.execute(stmt)
            print(f"{i} ok rowcount={cur.rowcount}")
        conn.commit()
        print("COMMIT")
    except Exception as exc:
        conn.rollback()
        print(f"FAIL: {exc}")
        raise
    finally:
        cur.close()
        conn.close()

    conn = psycopg2.connect(url)
    cur = conn.cursor()
    cur.execute(
        """
        SELECT 'cliente' t, count(*)::int c FROM cliente WHERE correo LIKE '%@seed.whopperking.local'
        UNION ALL SELECT 'pedido', count(*)::int FROM pedido WHERE numero_pedido LIKE 'SEED-%'
        UNION ALL SELECT 'insumo', count(*)::int FROM insumo
        UNION ALL SELECT 'lote', count(*)::int FROM lote WHERE num_lote LIKE '%SEED%'
        UNION ALL SELECT 'detalle_receta', count(*)::int FROM detalle_receta
        UNION ALL SELECT 'pqrs', count(*)::int FROM pqrs WHERE num_radicado LIKE 'PQRS-SEED-%'
        ORDER BY 1
        """
    )
    for row in cur.fetchall():
        print(row)
    cur.close()
    conn.close()


if __name__ == "__main__":
    main()
