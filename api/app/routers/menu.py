from fastapi import APIRouter, Query

from ..db import get_conn
from ..schemas import MenuItemOut

router = APIRouter(prefix="/menu", tags=["menu"])


@router.get("", response_model=list[MenuItemOut])
def listar_menu(
    categoria: str | None = Query(default=None),
):
    """HU-02 · Menú público (sin auth). No expone clientes ni inventario."""
    sql = """
        select id_seleccionable, tipo, nombre, precio::float, descripcion,
               categoria, subcategoria
        from seleccionable
    """
    params: list = []
    if categoria:
        sql += " where categoria = %s"
        params.append(categoria)
    sql += " order by categoria nulls last, nombre"

    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(sql, params)
            rows = cur.fetchall()

    return [
        MenuItemOut(
            id_seleccionable=r[0],
            tipo=r[1],
            nombre=r[2],
            precio=float(r[3]),
            descripcion=r[4],
            categoria=r[5],
            subcategoria=r[6],
        )
        for r in rows
    ]
