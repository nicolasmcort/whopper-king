from typing import Any

from fastapi import Depends, HTTPException, status

from .auth import require_user
from .db import get_conn


_CLIENTE_COLS = (
    "id_cliente, cognito_sub, correo, nombre, telefono, "
    "coalesce(consentimiento_tratamiento, false), consentimiento_fecha, "
    "consentimiento_finalidad"
)


def _row_to_cliente(row: tuple) -> dict[str, Any]:
    return {
        "id_cliente": row[0],
        "cognito_sub": row[1],
        "correo": row[2],
        "nombre": row[3],
        "telefono": row[4],
        "consentimiento_tratamiento": bool(row[5]),
        "consentimiento_fecha": row[6],
        "consentimiento_finalidad": row[7],
    }


def get_or_404_cliente_by_id(id_cliente: int) -> dict[str, Any]:
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                f"select {_CLIENTE_COLS} from cliente where id_cliente = %s",
                (id_cliente,),
            )
            row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Cliente no encontrado")
    return _row_to_cliente(row)


def require_cliente(user: dict = Depends(require_user)) -> dict[str, Any]:
    """Resuelve el perfil BD a partir del JWT Cognito (cognito_sub)."""
    sub = user.get("sub")
    if not sub:
        raise HTTPException(status_code=401, detail="Token sin sub")
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                f"select {_CLIENTE_COLS} from cliente where cognito_sub = %s",
                (sub,),
            )
            row = cur.fetchone()
    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Cliente no registrado en BD; llama POST /api/v1/clientes",
        )
    out = _row_to_cliente(row)
    out["jwt"] = user
    return out


def fetch_direcciones(id_cliente: int) -> list[dict[str, Any]]:
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                select id_direccion, nombre, direccion, barrio, apartamento,
                       indicacion_adicional, predeterminado, id_cliente
                from direccion where id_cliente = %s
                order by predeterminado desc, id_direccion
                """,
                (id_cliente,),
            )
            rows = cur.fetchall()
    return [
        {
            "id_direccion": r[0],
            "nombre": r[1],
            "direccion": r[2],
            "barrio": r[3],
            "apartamento": r[4],
            "indicacion_adicional": r[5],
            "predeterminado": r[6],
            "id_cliente": r[7],
        }
        for r in rows
    ]
