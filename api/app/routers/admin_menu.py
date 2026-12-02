"""Admin: catálogo local con push inmediato a Loyverse."""

from fastapi import APIRouter, Depends, HTTPException

from ..auth import require_admin
from ..config import get_settings
from ..db import get_conn
from ..loyverse import push_item_to_loyverse
from ..schemas import MenuItemAdminCreate, MenuItemAdminUpdate, MenuItemOut

router = APIRouter(prefix="/admin/menu", tags=["admin-menu"])


def _row_to_out(r: tuple) -> MenuItemOut:
    return MenuItemOut(
        id_seleccionable=r[0],
        tipo=r[1],
        nombre=r[2],
        precio=float(r[3]),
        descripcion=r[4],
        categoria=r[5],
        subcategoria=r[6],
    )


@router.get("", response_model=list[MenuItemOut])
def listar_menu_admin(_user: dict = Depends(require_admin)):
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                select id_seleccionable, tipo, nombre, precio::float,
                       descripcion, categoria, subcategoria
                from seleccionable
                order by categoria nulls last, nombre
                """
            )
            rows = cur.fetchall()
    return [_row_to_out(r) for r in rows]


@router.post("", response_model=MenuItemOut)
async def crear_menu_admin(
    body: MenuItemAdminCreate,
    _user: dict = Depends(require_admin),
):
    """Crea en Neon y empuja al instante a Loyverse (cuenta prueba/producción)."""
    settings = get_settings()
    tipo = body.tipo or (
        "combo" if (body.categoria or "").lower().startswith("combo") else "producto"
    )

    push = await push_item_to_loyverse(
        settings,
        nombre=body.nombre.strip(),
        precio=float(body.precio),
        descripcion=body.descripcion,
        categoria=body.categoria,
    )
    if push.get("status") == "error":
        raise HTTPException(
            status_code=502,
            detail=f"Loyverse rechazó el alta: {push.get('body') or push}",
        )

    loy_id = push.get("loyverse_item_id") if push.get("status") == "ok" else None
    loy_var = push.get("loyverse_variant_id") if push.get("status") == "ok" else None

    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                insert into seleccionable (
                  tipo, nombre, precio, descripcion, categoria, subcategoria,
                  loyverse_item_id, loyverse_variant_id
                ) values (%s, %s, %s, %s, %s, %s, %s, %s)
                returning id_seleccionable, tipo, nombre, precio::float,
                          descripcion, categoria, subcategoria
                """,
                (
                    tipo,
                    body.nombre.strip(),
                    body.precio,
                    body.descripcion,
                    body.categoria,
                    body.subcategoria,
                    loy_id,
                    loy_var,
                ),
            )
            row = cur.fetchone()
        conn.commit()

    return _row_to_out(row)


@router.patch("/{id_seleccionable}", response_model=MenuItemOut)
async def actualizar_menu_admin(
    id_seleccionable: int,
    body: MenuItemAdminUpdate,
    _user: dict = Depends(require_admin),  # noqa: B008 — FastAPI Depends
):
    """Actualiza Neon y refleja el cambio al instante en Loyverse."""
    settings = get_settings()
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                select id_seleccionable, tipo, nombre, precio::float, descripcion,
                       categoria, subcategoria, loyverse_item_id, loyverse_variant_id
                from seleccionable where id_seleccionable = %s
                """,
                (id_seleccionable,),
            )
            row = cur.fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Ítem no encontrado")

            nombre = body.nombre.strip() if body.nombre else row[2]
            precio_ant = float(row[3])
            precio = float(body.precio) if body.precio is not None else precio_ant
            desc = body.descripcion if body.descripcion is not None else row[4]
            cat = body.categoria if body.categoria is not None else row[5]
            sub = body.subcategoria if body.subcategoria is not None else row[6]
            tipo = body.tipo if body.tipo is not None else row[1]
            loy_id = row[7]
            loy_var = row[8]

            if body.precio is not None and abs(precio - precio_ant) > 0.001:
                cur.execute(
                    """
                    insert into historial_precio (
                      id_seleccionable, precio_anterior, precio_nuevo, motivo, actor_sub
                    ) values (%s, %s, %s, %s, %s)
                    """,
                    (
                        id_seleccionable,
                        precio_ant,
                        precio,
                        "Cambio desde panel admin (Tabla 10)",
                        _user.get("sub"),
                    ),
                )

            push = await push_item_to_loyverse(
                settings,
                nombre=nombre,
                precio=precio,
                descripcion=desc,
                categoria=cat,
                loyverse_item_id=loy_id,
                loyverse_variant_id=loy_var,
            )
            if push.get("status") == "error":
                raise HTTPException(
                    status_code=502,
                    detail=f"Loyverse rechazó la actualización: {push.get('body') or push}",
                )
            if push.get("status") == "ok":
                loy_id = push.get("loyverse_item_id") or loy_id
                loy_var = push.get("loyverse_variant_id") or loy_var

            cur.execute(
                """
                update seleccionable
                set tipo = %s, nombre = %s, precio = %s, descripcion = %s,
                    categoria = %s, subcategoria = %s,
                    loyverse_item_id = %s, loyverse_variant_id = %s
                where id_seleccionable = %s
                returning id_seleccionable, tipo, nombre, precio::float,
                          descripcion, categoria, subcategoria
                """,
                (
                    tipo,
                    nombre,
                    precio,
                    desc,
                    cat,
                    sub,
                    loy_id,
                    loy_var,
                    id_seleccionable,
                ),
            )
            out = cur.fetchone()
        conn.commit()

    return _row_to_out(out)
