"""
Operaciones admin alineadas al Mapa de API (Hito 2).

- Aviso al confirmar = estado en app (sin WhatsApp Cloud API).
- Margen = (precio - costo_ficha) / precio; +12% MO +3% empaque.
- Al confirmar: baja stock Neon por ficha y sincroniza niveles a Loyverse.
- Corrección = movimiento aparte; ajusta Neon y empuja stock a Loyverse.
- Fichas técnicas: GET/PUT /productos/{id}/receta.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from ..auth import require_admin, require_staff, user_email
from ..config import get_settings
from ..db import get_conn
from ..loyverse import sync_insumos_stock_batch
from ..stock_peps import descontar_insumo_peps, reponer_insumo
from ..units import normalize_unit, to_insumo_unit

router = APIRouter(tags=["admin-ops"])

# Supuesto margen (no viene numérico en Hito 1; se fija para poder calcular)
MO_PCT = 0.12
PACK_PCT = 0.03


class CorreccionLineaIn(BaseModel):
    id_detalle: int
    cantidad_corregida: int = Field(ge=0)


class CorreccionPedidoIn(BaseModel):
    lineas: list[CorreccionLineaIn] = Field(min_length=1)
    nota: str | None = None


class RecetaLineaIn(BaseModel):
    id_insumo: int
    cantidad_receta: float = Field(gt=0)
    modo_porcion: Literal["fijo", "a_ojo"] = "fijo"


class RecetaPutIn(BaseModel):
    lineas: list[RecetaLineaIn] = Field(default_factory=list)


UbicacionLote = Literal["cuarto_frio", "nevera", "bodega"]
CalidadLote = Literal["ok", "regular", "rechazado"]


class EntradaLoteIn(BaseModel):
    """HU-013 - registrar mercancía recibida."""

    id_insumo: int | None = None
    nombre_insumo: str | None = None
    unidad: str | None = None
    stock_minimo: float | None = Field(default=None, ge=0)
    cantidad: float = Field(gt=0)
    fecha: str  # YYYY-MM-DD
    precio: float = Field(ge=0)
    ubicacion: UbicacionLote
    calidad: CalidadLote = "ok"
    proveedor: str = Field(min_length=1)
    num_lote: str | None = None
    vencimiento: str | None = None
    nota: str | None = None


def _period_bounds(periodo: str) -> tuple[datetime, datetime]:
    now = datetime.now(timezone.utc)
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    if periodo == "mes":
        return now - timedelta(days=30), now
    if periodo == "semana":
        return now - timedelta(days=7), now
    if periodo == "ayer":
        return today_start - timedelta(days=1), today_start
    return today_start, now


def _qty_sql() -> str:
    return "COALESCE(d.cantidad_efectiva, d.cantidad)"


@router.get("/insumos")
def listar_insumos(
    alerta: bool = Query(False),
    _user: dict = Depends(require_staff),
):
    """HU-014 - Stock desde Neon (también cocina)."""
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                select id_insumo, nombre, cantidad_actual::float, stock_minimo::float,
                       unidad, costo_unitario::float,
                       case
                         when cantidad_actual <= 0 then 'agotado'
                         when cantidad_actual <= stock_minimo * 0.5 then 'bajo'
                         when cantidad_actual <= stock_minimo then 'proximo'
                         else 'ok'
                       end as estado
                from insumo
                order by
                  case
                    when cantidad_actual <= 0 then 0
                    when cantidad_actual <= stock_minimo * 0.5 then 1
                    when cantidad_actual <= stock_minimo then 2
                    else 3
                  end,
                  nombre
                """
            )
            rows = cur.fetchall()
    items = [
        {
            "id_insumo": r[0],
            "nombre": r[1],
            "cantidad_actual": r[2],
            "stock_minimo": r[3],
            "unidad": r[4],
            "costo_unitario": r[5],
            "estado": r[6],
            # Solo Agotado / Debajo del mínimo (no «próximo»).
            "en_alerta": r[6] in ("agotado", "bajo"),
        }
        for r in rows
    ]
    if alerta:
        items = [i for i in items if i["en_alerta"]]
    return items


class InsumoAlertaIn(BaseModel):
    """HU-014 - umbral mínimo y unidad de alerta del insumo."""

    stock_minimo: float = Field(ge=0)
    unidad: str | None = None


@router.patch("/insumos/{id_insumo}")
def actualizar_alerta_insumo(
    id_insumo: int,
    body: InsumoAlertaIn,
    _user: dict = Depends(require_staff),
):
    """Actualiza stock mínimo (y opcionalmente unidad) para la alerta de inventario."""
    unidad = normalize_unit(body.unidad) if body.unidad else None
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "select id_insumo, unidad from insumo where id_insumo = %s",
                (id_insumo,),
            )
            row = cur.fetchone()
            if not row:
                raise HTTPException(404, "Insumo no encontrado")
            if unidad:
                cur.execute(
                    """
                    update insumo
                       set stock_minimo = %s, unidad = %s
                     where id_insumo = %s
                    returning id_insumo, nombre, cantidad_actual::float, stock_minimo::float, unidad
                    """,
                    (body.stock_minimo, unidad, id_insumo),
                )
            else:
                cur.execute(
                    """
                    update insumo
                       set stock_minimo = %s
                     where id_insumo = %s
                    returning id_insumo, nombre, cantidad_actual::float, stock_minimo::float, unidad
                    """,
                    (body.stock_minimo, id_insumo),
                )
            updated = cur.fetchone()
            conn.commit()
    assert updated is not None
    stock = float(updated[2] or 0)
    minimo = float(updated[3] or 0)
    if stock <= 0:
        estado = "agotado"
    elif stock <= minimo * 0.5:
        estado = "bajo"
    elif stock <= minimo:
        estado = "proximo"
    else:
        estado = "ok"
    return {
        "id_insumo": updated[0],
        "nombre": updated[1],
        "cantidad_actual": stock,
        "stock_minimo": minimo,
        "unidad": updated[4],
        "estado": estado,
        "en_alerta": estado in ("agotado", "bajo"),
        "mensaje": "Alerta de stock actualizada",
    }


@router.get("/proveedores")
def listar_proveedores(_user: dict = Depends(require_staff)):
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("select id_proveedor, nombre from proveedor order by nombre")
            rows = cur.fetchall()
    return [{"id_proveedor": r[0], "nombre": r[1]} for r in rows]


@router.get("/lotes")
def listar_lotes(
    id_insumo: int | None = Query(None),
    por_vencer_dias: int | None = Query(
        None, ge=1, le=365, description="Solo lotes que vencen en N días (RNF-24)"
    ),
    solo_con_stock: bool = Query(True),
    _user: dict = Depends(require_staff),
):
    """Lotes con PEPS: más viejos primero. Filtro por vencimiento (perecederos)."""
    clauses = ["(%s::int is null or l.id_insumo = %s)"]
    params: list[Any] = [id_insumo, id_insumo]
    if solo_con_stock:
        clauses.append("coalesce(l.cantidad_restante, l.cantidad) > 0")
    if por_vencer_dias is not None:
        clauses.append("l.vencimiento is not null")
        clauses.append("l.vencimiento <= (current_date + (%s || ' days')::interval)::date")
        params.append(str(por_vencer_dias))
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                f"""
                select l.id_lote, l.num_lote, l.cantidad::float,
                       coalesce(l.cantidad_restante, l.cantidad)::float,
                       l.fecha, l.vencimiento, l.precio_compra::float,
                       l.ubicacion, l.calidad, l.actor_sub,
                       i.id_insumo, i.nombre, i.unidad,
                       p.nombre,
                       case
                         when l.vencimiento is null then null
                         when l.vencimiento < current_date then 'vencido'
                         when l.vencimiento <= current_date + 3 then 'por_vencer'
                         else 'ok'
                       end as alerta_vencimiento,
                       (l.vencimiento - current_date) as dias_para_vencer
                from lote l
                join insumo i on i.id_insumo = l.id_insumo
                join proveedor p on p.id_proveedor = l.id_proveedor
                where {" and ".join(clauses)}
                order by
                  case when l.vencimiento is null then 1 else 0 end,
                  l.vencimiento asc nulls last,
                  l.fecha asc, l.id_lote asc
                """,
                params,
            )
            rows = cur.fetchall()
    return [
        {
            "id_lote": r[0],
            "num_lote": r[1],
            "cantidad": r[2],
            "cantidad_restante": r[3],
            "fecha": r[4].isoformat() if r[4] else None,
            "vencimiento": r[5].isoformat() if r[5] else None,
            "precio": float(r[6] or 0),
            "ubicacion": r[7],
            "calidad": r[8],
            "actor_sub": r[9],
            "id_insumo": r[10],
            "insumo": r[11],
            "unidad": r[12],
            "proveedor": r[13],
            "alerta_vencimiento": r[14],
            "dias_para_vencer": int(r[15]) if r[15] is not None else None,
        }
        for r in rows
    ]


@router.post("/lotes/entrada")
def registrar_entrada(body: EntradaLoteIn, user: dict = Depends(require_staff)):
    """HU-013 - anota entrada: stock sube; lote con fecha, proveedor, precio, lugar."""
    if body.cantidad is None or not body.fecha or body.precio is None:
        raise HTTPException(400, "Faltan la cantidad, la fecha o el precio.")
    try:
        from datetime import date as date_cls

        fecha = date_cls.fromisoformat(body.fecha)
        vence = date_cls.fromisoformat(body.vencimiento) if body.vencimiento else None
    except ValueError as exc:
        raise HTTPException(400, "Faltan la cantidad, la fecha o el precio.") from exc

    if body.cantidad <= 0 or body.precio < 0:
        raise HTTPException(400, "Faltan la cantidad, la fecha o el precio.")

    actor = str(user.get("sub") or user_email(user) or "")[:128] or None
    ubic_label = {
        "cuarto_frio": "cuarto frío",
        "nevera": "nevera",
        "bodega": "bodega",
    }.get(body.ubicacion, body.ubicacion)

    try:
        with get_conn() as conn:
            with conn.cursor() as cur:
                id_insumo = body.id_insumo
                cantidad_stock = float(body.cantidad)
                unidad_mov = normalize_unit(body.unidad or "kg")
                if id_insumo is None:
                    nombre = (body.nombre_insumo or "").strip()
                    unidad = unidad_mov
                    if not nombre:
                        raise HTTPException(400, "Indique el insumo.")
                    cur.execute(
                        """
                        insert into insumo (nombre, cantidad_actual, stock_minimo, unidad, costo_unitario)
                        values (%s, 0, %s, %s, %s)
                        returning id_insumo
                        """,
                        (
                            nombre,
                            body.stock_minimo if body.stock_minimo is not None else 0,
                            unidad,
                            body.precio,
                        ),
                    )
                    id_insumo = cur.fetchone()[0]
                else:
                    cur.execute(
                        "select id_insumo, unidad from insumo where id_insumo = %s",
                        (id_insumo,),
                    )
                    irow = cur.fetchone()
                    if not irow:
                        raise HTTPException(404, "No se encontró el insumo.")
                    # RNF-22: convertir a la unidad del insumo si el operador midió en otra
                    cantidad_stock, unidad_mov = to_insumo_unit(
                        body.cantidad, body.unidad, irow[1]
                    )

                prov_nombre = body.proveedor.strip()
                cur.execute(
                    "select id_proveedor from proveedor where lower(nombre) = lower(%s)",
                    (prov_nombre,),
                )
                prow = cur.fetchone()
                if prow:
                    id_prov = prow[0]
                else:
                    cur.execute(
                        "insert into proveedor (nombre) values (%s) returning id_proveedor",
                        (prov_nombre,),
                    )
                    id_prov = cur.fetchone()[0]

                entra_stock = body.calidad != "rechazado"
                cant_rest = cantidad_stock if entra_stock else 0.0

                cur.execute(
                    """
                    insert into lote (
                      num_lote, cantidad, cantidad_restante, fecha, vencimiento,
                      id_insumo, id_proveedor, id_personal, precio_compra,
                      ubicacion, calidad, actor_sub
                    ) values (%s, %s, %s, %s, %s, %s, %s, null, %s, %s, %s, %s)
                    returning id_lote
                    """,
                    (
                        body.num_lote or f"ENT-{fecha.isoformat()}-{id_insumo}",
                        cantidad_stock,
                        cant_rest,
                        fecha,
                        vence,
                        id_insumo,
                        id_prov,
                        body.precio,
                        body.ubicacion,
                        body.calidad,
                        actor,
                    ),
                )
                id_lote = cur.fetchone()[0]

                if entra_stock:
                    cur.execute(
                        """
                        update insumo
                        set cantidad_actual = cantidad_actual + %s,
                            costo_unitario = case
                              when %s > 0 then %s
                              else costo_unitario
                            end
                        where id_insumo = %s
                        returning nombre, unidad, cantidad_actual::float
                        """,
                        (cantidad_stock, body.precio, body.precio, id_insumo),
                    )
                else:
                    cur.execute(
                        """
                        select nombre, unidad, cantidad_actual::float
                        from insumo where id_insumo = %s
                        """,
                        (id_insumo,),
                    )
                nom, und, stock = cur.fetchone()

                conv_note = ""
                if body.unidad and normalize_unit(body.unidad) != normalize_unit(und):
                    conv_note = (
                        f" - convertido {body.cantidad} {normalize_unit(body.unidad)}"
                        f" → {cantidad_stock} {und}"
                    )
                cur.execute(
                    """
                    insert into movimiento_stock
                      (id_insumo, tipo, cantidad, actor_sub, nota)
                    values (%s, %s, %s, %s, %s)
                    """,
                    (
                        id_insumo,
                        "entrada_compra" if entra_stock else "entrada_rechazada",
                        cantidad_stock if entra_stock else 0,
                        actor,
                        f"lote {id_lote} - {ubic_label} - {prov_nombre} - "
                        f"${body.precio:.0f}/{und} - calidad {body.calidad}"
                        + conv_note
                        + (f" - {body.nota}" if body.nota else ""),
                    ),
                )
                conn.commit()
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            500, "No se pudo registrar la entrada. Intente de nuevo."
        ) from exc

    return {
        "id_lote": id_lote,
        "id_insumo": id_insumo,
        "insumo": nom,
        "unidad": und,
        "cantidad": cantidad_stock,
        "cantidad_ingresada": body.cantidad,
        "unidad_ingresada": normalize_unit(body.unidad) if body.unidad else und,
        "stock_actual": stock,
        "ubicacion": body.ubicacion,
        "mensaje": f"Entrada guardada. Quedó en {ubic_label}.",
    }


@router.get("/pedidos")
def listar_pedidos_admin(
    lugar: str | None = None,
    periodo: Literal["dia", "ayer", "semana", "mes"] = "semana",
    _user: dict = Depends(require_admin),
):
    """Listado admin (Mapa API §3.6)."""
    start, end = _period_bounds(periodo)
    with get_conn() as conn:
        with conn.cursor() as cur:
            sql = """
                select p.id_pedido, p.numero_pedido, p.id_cliente, p.total::float,
                       p.fecha, p.lugar, p.numero_mesa, p.estado, p.metodo_pago,
                       p.aviso_cliente, c.nombre
                from pedido p
                join cliente c on c.id_cliente = p.id_cliente
                where p.fecha >= %s and p.fecha <= %s
            """
            params: list[Any] = [start, end]
            if lugar:
                sql += " and p.lugar = %s"
                params.append(lugar)
            sql += " order by p.fecha desc"
            cur.execute(sql, params)
            rows = cur.fetchall()
    return [
        {
            "id_pedido": r[0],
            "numero_pedido": r[1],
            "id_cliente": r[2],
            "total": r[3],
            "fecha": r[4],
            "lugar": r[5],
            "numero_mesa": r[6],
            "estado": r[7],
            "metodo_pago": r[8],
            "aviso_cliente": r[9],
            "cliente_nombre": r[10],
        }
        for r in rows
    ]


def _descontar_ficha_venta(
    cur,
    id_pedido: int,
    actor: str | None,
) -> list[dict[str, Any]]:
    """Baja stock por ficha (DetalleReceta × cantidad efectiva) en Neon."""
    cur.execute(
        """
        select d.id_detalle, d.id_seleccionable,
               COALESCE(d.cantidad_efectiva, d.cantidad), s.nombre
        from detalle_pedido d
        join seleccionable s on s.id_seleccionable = d.id_seleccionable
        where d.id_pedido = %s
        """,
        (id_pedido,),
    )
    lineas = cur.fetchall()
    movimientos: list[dict[str, Any]] = []
    for id_det, id_sel, qty, nombre in lineas:
        qty_f = float(qty)
        if qty_f <= 0:
            continue
        cur.execute(
            """
            select i.id_insumo, i.nombre, dr.cantidad_receta::float, i.unidad
            from producto p
            join detalle_receta dr on dr.id_producto = p.id_producto
            join insumo i on i.id_insumo = dr.id_insumo
            where p.id_seleccionable = %s
            """,
            (id_sel,),
        )
        recetas = cur.fetchall()
        if not recetas:
            movimientos.append(
                {
                    "id_detalle": id_det,
                    "plato": nombre,
                    "aviso": "Sin ficha; no se descontó inventario",
                }
            )
            continue
        for id_insumo, nom_i, cant_r, unidad in recetas:
            salida = qty_f * float(cant_r)
            if salida <= 0:
                continue
            descontar_insumo_peps(
                cur,
                int(id_insumo),
                salida,
                tipo="salida_venta",
                actor_sub=actor,
                nota=f"venta {nombre} ×{qty_f} → −{salida} {unidad} ({nom_i})",
            )
            cur.execute(
                """
                insert into modificacion_pedido (
                  id_detalle, id_insumo, tipo, cantidad,
                  creado_en, actor_sub, cantidad_anterior, nota
                ) values (%s, %s, 'salida_venta', %s, now(), %s, %s, %s)
                """,
                (
                    id_det,
                    id_insumo,
                    salida,
                    actor,
                    qty_f,
                    f"venta {nombre} ×{qty_f} → −{salida} {unidad}",
                ),
            )
            movimientos.append(
                {
                    "id_detalle": id_det,
                    "id_insumo": id_insumo,
                    "plato": nombre,
                    "insumo": nom_i,
                    "salida": salida,
                    "unidad": unidad,
                }
            )
    return movimientos


def _reponer_ficha_venta(
    cur,
    id_pedido: int,
    actor: str | None,
    *,
    tipo: str = "entrada_anulacion",
) -> list[dict[str, Any]]:
    """Espejo de _descontar_ficha_venta: repone stock por ficha (RNF-21)."""
    cur.execute(
        """
        select d.id_detalle, d.id_seleccionable,
               COALESCE(d.cantidad_efectiva, d.cantidad), s.nombre
        from detalle_pedido d
        join seleccionable s on s.id_seleccionable = d.id_seleccionable
        where d.id_pedido = %s
        """,
        (id_pedido,),
    )
    lineas = cur.fetchall()
    movimientos: list[dict[str, Any]] = []
    for id_det, id_sel, qty, nombre in lineas:
        qty_f = float(qty)
        if qty_f <= 0:
            continue
        cur.execute(
            """
            select i.id_insumo, i.nombre, dr.cantidad_receta::float, i.unidad
            from producto p
            join detalle_receta dr on dr.id_producto = p.id_producto
            join insumo i on i.id_insumo = dr.id_insumo
            where p.id_seleccionable = %s
            """,
            (id_sel,),
        )
        for id_insumo, nom_i, cant_r, unidad in cur.fetchall():
            entrada = qty_f * float(cant_r)
            if entrada <= 0:
                continue
            reponer_insumo(
                cur,
                int(id_insumo),
                entrada,
                tipo=tipo,
                actor_sub=actor,
                nota=f"anulación {nombre} ×{qty_f} → +{entrada} {unidad} ({nom_i})",
            )
            cur.execute(
                """
                insert into modificacion_pedido (
                  id_detalle, id_insumo, tipo, cantidad,
                  creado_en, actor_sub, cantidad_anterior, nota
                ) values (%s, %s, %s, %s, now(), %s, %s, %s)
                """,
                (
                    id_det,
                    id_insumo,
                    tipo,
                    entrada,
                    actor,
                    qty_f,
                    f"anulación {nombre} ×{qty_f} → +{entrada} {unidad}",
                ),
            )
            movimientos.append(
                {
                    "id_detalle": id_det,
                    "id_insumo": id_insumo,
                    "plato": nombre,
                    "insumo": nom_i,
                    "entrada": entrada,
                    "unidad": unidad,
                }
            )
    return movimientos


@router.get("/movimientos")
def listar_movimientos(
    limite: int = Query(80, ge=1, le=300),
    id_insumo: int | None = None,
    tipo: str | None = None,
    _user: dict = Depends(require_staff),
):
    """RNF-20 - Historial auditado (fecha, hora, actor). No se borran filas."""
    clauses = ["1=1"]
    params: list[Any] = []
    if id_insumo is not None:
        clauses.append("m.id_insumo = %s")
        params.append(id_insumo)
    if tipo:
        clauses.append("m.tipo = %s")
        params.append(tipo)
    params.append(limite)
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                f"""
                select m.id_movimiento, m.id_insumo, i.nombre, i.unidad, m.tipo,
                       m.cantidad::float, m.receipt_number, m.item_name, m.turno,
                       m.creado_en, m.actor_sub, m.nota, m.id_movimiento_origen,
                       exists(
                         select 1 from movimiento_stock r
                         where r.id_movimiento_origen = m.id_movimiento
                       ) as ya_revertido
                from movimiento_stock m
                join insumo i on i.id_insumo = m.id_insumo
                where {" and ".join(clauses)}
                order by m.creado_en desc, m.id_movimiento desc
                limit %s
                """,
                params,
            )
            rows = cur.fetchall()
    return [
        {
            "id_movimiento": r[0],
            "id_insumo": r[1],
            "insumo": r[2],
            "unidad": r[3],
            "tipo": r[4],
            "cantidad": r[5],
            "receipt_number": r[6],
            "item_name": r[7],
            "turno": r[8],
            "creado_en": r[9].isoformat() if r[9] else None,
            "actor_sub": r[10],
            "nota": r[11],
            "id_movimiento_origen": r[12],
            "ya_revertido": bool(r[13]),
        }
        for r in rows
    ]


@router.post("/movimientos/{id_movimiento}/revertir")
async def revertir_movimiento(
    id_movimiento: int,
    user: dict = Depends(require_admin),
):
    """RNF-20 - Compensa un movimiento con otro (nunca borra el original)."""
    actor = user.get("sub")
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                select id_movimiento, id_insumo, tipo, cantidad::float,
                       receipt_number, item_name, turno, nota
                from movimiento_stock where id_movimiento = %s
                """,
                (id_movimiento,),
            )
            row = cur.fetchone()
            if not row:
                raise HTTPException(404, "Movimiento no encontrado")
            mid, id_insumo, tipo, qty, receipt, item, turno, nota = row
            cur.execute(
                """
                select 1 from movimiento_stock
                where id_movimiento_origen = %s limit 1
                """,
                (mid,),
            )
            if cur.fetchone():
                raise HTTPException(400, "Este movimiento ya fue revertido.")
            if tipo.startswith("entrada"):
                descontar_insumo_peps(
                    cur,
                    int(id_insumo),
                    float(qty),
                    tipo="salida_reversion",
                    actor_sub=actor,
                    receipt_number=receipt,
                    item_name=item,
                    turno=turno,
                    nota=f"revierte #{mid}" + (f" - {nota}" if nota else ""),
                    id_movimiento_origen=mid,
                )
                sentido = "salida"
            else:
                reponer_insumo(
                    cur,
                    int(id_insumo),
                    float(qty),
                    tipo="entrada_reversion",
                    actor_sub=actor,
                    receipt_number=receipt,
                    item_name=item,
                    turno=turno,
                    nota=f"revierte #{mid}" + (f" - {nota}" if nota else ""),
                    id_movimiento_origen=mid,
                )
                sentido = "entrada"
            conn.commit()
    loy = await sync_insumos_stock_batch(get_settings(), [int(id_insumo)])
    return {
        "id_movimiento_origen": mid,
        "sentido": sentido,
        "mensaje": f"Movimiento #{mid} compensado (no se borró el original).",
        "loyverse_sync": loy,
    }


@router.get("/pedidos/{id_pedido}/detalle")
def detalle_pedido_admin(id_pedido: int, _user: dict = Depends(require_admin)):
    """Detalle + líneas para UI de corrección HU-010.

    Ruta `/detalle` (no `GET /pedidos/{id}`): esa la usa el router de cliente
    con `require_cliente` y devolvía «Pedido de otro cliente» al staff.
    """
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                select p.id_pedido, p.numero_pedido, p.total::float, p.fecha,
                       p.lugar, p.estado, p.aviso_cliente,
                       coalesce(p.stock_descontado, false), c.nombre
                from pedido p
                join cliente c on c.id_cliente = p.id_cliente
                where p.id_pedido = %s
                """,
                (id_pedido,),
            )
            p = cur.fetchone()
            if not p:
                raise HTTPException(404, "Pedido no encontrado")
            cur.execute(
                """
                select d.id_detalle, d.id_seleccionable, s.nombre,
                       d.cantidad, coalesce(d.cantidad_efectiva, d.cantidad),
                       d.precio_unitario::float
                from detalle_pedido d
                join seleccionable s on s.id_seleccionable = d.id_seleccionable
                where d.id_pedido = %s
                order by d.id_detalle
                """,
                (id_pedido,),
            )
            lineas = cur.fetchall()
    return {
        "id_pedido": p[0],
        "numero_pedido": p[1],
        "total": p[2],
        "fecha": p[3],
        "lugar": p[4],
        "estado": p[5],
        "aviso_cliente": p[6],
        "stock_descontado": p[7],
        "cliente_nombre": p[8],
        "lineas": [
            {
                "id_detalle": l[0],
                "id_seleccionable": l[1],
                "nombre": l[2],
                "cantidad": l[3],
                "cantidad_efectiva": l[4],
                "precio_unitario": l[5],
            }
            for l in lineas
        ],
    }


@router.post("/pedidos/{id_pedido}/confirmar")
async def confirmar_pedido(id_pedido: int, user: dict = Depends(require_admin)):
    """Confirma pedido, baja ficha en Neon y sincroniza stock a Loyverse."""
    actor = user.get("sub")
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                select estado, coalesce(stock_descontado, false)
                from pedido where id_pedido = %s
                """,
                (id_pedido,),
            )
            row = cur.fetchone()
            if not row:
                raise HTTPException(404, "Pedido no encontrado")
            estado_prev, ya_descontado = row[0], bool(row[1])
            salidas: list[dict[str, Any]] = []

            if estado_prev not in ("confirmado", "entregado", "en_cocina"):
                cur.execute(
                    """
                    update pedido
                    set estado = 'confirmado', aviso_cliente = true
                    where id_pedido = %s
                    """,
                    (id_pedido,),
                )

            if not ya_descontado:
                salidas = _descontar_ficha_venta(cur, id_pedido, actor)
                cur.execute(
                    """
                    update pedido set stock_descontado = true
                    where id_pedido = %s
                    """,
                    (id_pedido,),
                )

            cur.execute(
                """
                select estado, aviso_cliente, coalesce(stock_descontado, false)
                from pedido where id_pedido = %s
                """,
                (id_pedido,),
            )
            estado, aviso, stock_ok = cur.fetchone()
            conn.commit()

    loyverse_sync: list[dict[str, Any]] = []
    if salidas:
        ids = [int(s["id_insumo"]) for s in salidas if s.get("id_insumo")]
        if ids:
            loyverse_sync = await sync_insumos_stock_batch(get_settings(), ids)

    msg_parts = []
    if estado_prev in ("confirmado", "entregado", "en_cocina") and ya_descontado:
        msg_parts.append("Ya estaba confirmado y el stock ya se había descontado.")
    else:
        if estado_prev not in ("confirmado", "entregado", "en_cocina"):
            msg_parts.append(
                "Pedido confirmado. El cliente verá el aviso al consultar el estado."
            )
        if not ya_descontado:
            ok_l = sum(1 for x in loyverse_sync if x.get("status") == "ok")
            msg_parts.append(
                f"Inventario: {len(salidas)} salida(s) Neon; "
                f"Loyverse {ok_l}/{len(loyverse_sync)} ok."
            )

    return {
        "id_pedido": id_pedido,
        "estado": estado,
        "aviso_cliente": aviso,
        "stock_descontado": stock_ok,
        "salidas_ficha": salidas,
        "loyverse_sync": loyverse_sync,
        "mensaje": " ".join(msg_parts) or "OK",
        "actor_sub": actor,
    }


@router.post("/pedidos/{id_pedido}/anular")
async def anular_pedido(id_pedido: int, user: dict = Depends(require_admin)):
    """RNF-21 - Anula el pedido y revierte el descuento de inventario si aplica."""
    actor = user.get("sub")
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                select estado, coalesce(stock_descontado, false),
                       coalesce(stock_revertido, false), numero_pedido
                from pedido where id_pedido = %s
                """,
                (id_pedido,),
            )
            row = cur.fetchone()
            if not row:
                raise HTTPException(404, "Pedido no encontrado")
            estado_prev, stock_ok, ya_rev, numero = row
            if estado_prev in ("anulado", "cancelado"):
                raise HTTPException(400, "El pedido ya está anulado.")

            entradas: list[dict[str, Any]] = []
            if stock_ok and not ya_rev:
                entradas = _reponer_ficha_venta(cur, id_pedido, actor)
                cur.execute(
                    """
                    update pedido
                    set estado = 'anulado', stock_revertido = true, aviso_cliente = true
                    where id_pedido = %s
                    """,
                    (id_pedido,),
                )
            else:
                cur.execute(
                    """
                    update pedido
                    set estado = 'anulado', aviso_cliente = true
                    where id_pedido = %s
                    """,
                    (id_pedido,),
                )
            conn.commit()

    loyverse_sync: list[dict[str, Any]] = []
    if entradas:
        ids = [int(e["id_insumo"]) for e in entradas if e.get("id_insumo")]
        if ids:
            loyverse_sync = await sync_insumos_stock_batch(get_settings(), ids)

    if stock_ok and not ya_rev:
        msg = (
            f"Pedido {numero} anulado. Se revirtió el inventario "
            f"({len(entradas)} movimiento(s))."
        )
    elif stock_ok and ya_rev:
        msg = f"Pedido {numero} anulado. El inventario ya se había revertido antes."
    else:
        msg = (
            f"Pedido {numero} anulado. No había descuento de inventario que revertir."
        )

    return {
        "id_pedido": id_pedido,
        "numero_pedido": numero,
        "estado": "anulado",
        "entradas_ficha": entradas,
        "loyverse_sync": loyverse_sync,
        "mensaje": msg,
        "actor_sub": actor,
    }


@router.post("/pedidos/{id_pedido}/correcciones")
async def corregir_pedido(
    id_pedido: int,
    body: CorreccionPedidoIn,
    user: dict = Depends(require_admin),
):
    """Corrección = otro movimiento; ajusta Neon y sincroniza Loyverse."""
    actor = user.get("sub")
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "select id_pedido from pedido where id_pedido = %s", (id_pedido,)
            )
            if not cur.fetchone():
                raise HTTPException(404, "Pedido no encontrado")

            movimientos: list[dict[str, Any]] = []
            for linea in body.lineas:
                cur.execute(
                    """
                    select d.id_detalle, d.id_seleccionable,
                           COALESCE(d.cantidad_efectiva, d.cantidad),
                           d.cantidad, s.nombre
                    from detalle_pedido d
                    join seleccionable s on s.id_seleccionable = d.id_seleccionable
                    where d.id_detalle = %s and d.id_pedido = %s
                    """,
                    (linea.id_detalle, id_pedido),
                )
                det = cur.fetchone()
                if not det:
                    raise HTTPException(
                        400, f"Detalle {linea.id_detalle} no pertenece al pedido"
                    )
                id_det, id_sel, qty_actual, _qty_orig, nombre = det
                nueva = linea.cantidad_corregida
                if nueva < 0:
                    raise HTTPException(400, "La cantidad corregida no es válida.")
                delta = qty_actual - nueva  # positivo = devolver insumos
                cur.execute(
                    """
                    update detalle_pedido
                    set cantidad_efectiva = %s
                    where id_detalle = %s
                    """,
                    (nueva, id_det),
                )
                cur.execute(
                    """
                    select i.id_insumo, i.nombre, dr.cantidad_receta::float, i.unidad
                    from producto p
                    join detalle_receta dr on dr.id_producto = p.id_producto
                    join insumo i on i.id_insumo = dr.id_insumo
                    where p.id_seleccionable = %s
                    """,
                    (id_sel,),
                )
                recetas = cur.fetchall()
                if not recetas and delta != 0:
                    movimientos.append(
                        {
                            "id_detalle": id_det,
                            "plato": nombre,
                            "aviso": "Sin ficha; solo se guardó cantidad_efectiva",
                            "cantidad_anterior": qty_actual,
                            "cantidad_corregida": nueva,
                        }
                    )
                for id_insumo, nom_i, cant_r, unidad in recetas:
                    ajuste = delta * float(cant_r)
                    if ajuste == 0:
                        continue
                    if ajuste < 0:
                        # Más consumo → PEPS
                        descontar_insumo_peps(
                            cur,
                            int(id_insumo),
                            -ajuste,
                            tipo="salida_correccion",
                            actor_sub=actor,
                            nota=body.nota
                            or f"corrección {nombre}: {qty_actual}→{nueva}",
                        )
                    else:
                        # Menos consumo → reponer con movimiento auditado (RNF-20)
                        reponer_insumo(
                            cur,
                            int(id_insumo),
                            ajuste,
                            tipo="entrada_correccion",
                            actor_sub=actor,
                            nota=body.nota
                            or f"corrección {nombre}: {qty_actual}→{nueva}",
                        )
                    cur.execute(
                        """
                        insert into modificacion_pedido (
                          id_detalle, id_insumo, tipo, cantidad,
                          creado_en, actor_sub, cantidad_anterior, nota
                        ) values (%s, %s, 'correccion', %s, now(), %s, %s, %s)
                        """,
                        (
                            id_det,
                            id_insumo,
                            abs(ajuste),
                            actor,
                            qty_actual,
                            body.nota
                            or f"corrección {nombre}: {qty_actual}→{nueva} ({unidad})",
                        ),
                    )
                    movimientos.append(
                        {
                            "id_detalle": id_det,
                            "id_insumo": id_insumo,
                            "plato": nombre,
                            "insumo": nom_i,
                            "ajuste_stock": ajuste,
                            "unidad": unidad,
                            "cantidad_anterior": qty_actual,
                            "cantidad_corregida": nueva,
                        }
                    )
            conn.commit()

    loyverse_sync: list[dict[str, Any]] = []
    ids = [int(m["id_insumo"]) for m in movimientos if m.get("id_insumo")]
    if ids:
        loyverse_sync = await sync_insumos_stock_batch(get_settings(), ids)

    return {
        "id_pedido": id_pedido,
        "ok": True,
        "movimientos": movimientos,
        "loyverse_sync": loyverse_sync,
        "nota": "La venta original no se borró; stats usan cantidad_efectiva.",
    }


def _has_loyverse_sales(cur, start, end) -> bool:
    cur.execute(
        """
        select 1 from venta_loyverse
        where receipt_date >= %s and receipt_date <= %s
        limit 1
        """,
        (start, end),
    )
    return cur.fetchone() is not None


@router.get("/estadisticas/resumen")
def stats_resumen(
    periodo: Literal["dia", "ayer", "semana", "mes"] = "dia",
    _user: dict = Depends(require_admin),
):
    """HU-005 - prioriza ventas Loyverse si hay recibos importados."""
    start, end = _period_bounds(periodo)
    q = _qty_sql()
    with get_conn() as conn:
        with conn.cursor() as cur:
            origen = "loyverse" if _has_loyverse_sales(cur, start, end) else "app"
            if origen == "loyverse":
                cur.execute(
                    """
                    select
                      coalesce(sum(total_money), 0)::float,
                      count(*),
                      coalesce(avg(total_money), 0)::float
                    from venta_loyverse
                    where receipt_date >= %s and receipt_date <= %s
                    """,
                    (start, end),
                )
                ventas, n_pedidos, ticket = cur.fetchone()
            else:
                cur.execute(
                    f"""
                    select
                      coalesce(sum(d.precio_unitario * {q}), 0)::float,
                      count(distinct p.id_pedido),
                      coalesce(avg(p.total), 0)::float
                    from pedido p
                    join detalle_pedido d on d.id_pedido = p.id_pedido
                    where p.fecha >= %s and p.fecha <= %s
                      and p.estado not in ('anulado', 'cancelado')
                    """,
                    (start, end),
                )
                ventas, n_pedidos, ticket = cur.fetchone()
            cur.execute(
                """
                select count(*) from insumo
                where cantidad_actual <= 0
                   or cantidad_actual <= stock_minimo * 0.5
                """
            )
            alertas = cur.fetchone()[0]
    return {
        "periodo": periodo,
        "desde": start.isoformat(),
        "hasta": end.isoformat(),
        "ventas_netas": ventas,
        "pedidos": n_pedidos,
        "ticket_promedio": ticket,
        "alertas_stock": alertas,
        "origen": origen,
    }


def _canal_label(canal: str) -> str:
    return {
        "domicilio": "Domicilios",
        "local": "Salón",
        "para_llevar": "Para llevar",
    }.get(canal, canal.replace("_", " ").title())


def _costos_ficha_map(cur) -> dict[int, float]:
    """id_seleccionable → costo ficha (insumos + MO + empaque)."""
    cur.execute(
        """
        select p.id_seleccionable,
               coalesce(sum(dr.cantidad_receta * i.costo_unitario), 0)::float
        from producto p
        join detalle_receta dr on dr.id_producto = p.id_producto
        join insumo i on i.id_insumo = dr.id_insumo
        group by p.id_seleccionable
        """
    )
    return {
        int(r[0]): float(r[1]) * (1 + MO_PCT) * (1 + PACK_PCT) for r in cur.fetchall()
    }


def _agg_canal_buckets(
    rows: list[tuple[str, float, int, float]],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], float, float]:
    """rows: (canal, ventas, pedidos, utilidades)."""
    total_v = sum(r[1] for r in rows) or 1.0
    total_u = sum(max(0.0, r[3]) for r in rows) or 1.0
    canales = [
        {
            "canal": r[0],
            "titulo": _canal_label(r[0]),
            "ventas": round(r[1], 2),
            "pedidos": int(r[2]),
            "utilidades": round(r[3], 2),
            "share_pct": round(100.0 * r[1] / total_v, 1),
            "share_utilidad_pct": round(100.0 * max(0.0, r[3]) / total_u, 1),
        }
        for r in rows
    ]
    # Barra Comparar canales: Domicilios vs Salón (local + para llevar).
    buckets = {
        "domicilio": {
            "clave": "domicilio",
            "titulo": "Domicilios",
            "ventas": 0.0,
            "utilidades": 0.0,
            "pedidos": 0,
        },
        "salon": {
            "clave": "salon",
            "titulo": "Salón",
            "ventas": 0.0,
            "utilidades": 0.0,
            "pedidos": 0,
        },
    }
    for r in rows:
        key = "domicilio" if r[0] == "domicilio" else "salon"
        buckets[key]["ventas"] += r[1]
        buckets[key]["utilidades"] += max(0.0, r[3])
        buckets[key]["pedidos"] += int(r[2])
    bv = sum(b["ventas"] for b in buckets.values()) or 1.0
    bu = sum(b["utilidades"] for b in buckets.values()) or 1.0
    comparar = []
    for b in (buckets["domicilio"], buckets["salon"]):
        comparar.append(
            {
                **b,
                "ventas": round(b["ventas"], 2),
                "utilidades": round(b["utilidades"], 2),
                "share_pct": round(100.0 * b["ventas"] / bv, 1),
                "share_utilidad_pct": round(100.0 * b["utilidades"] / bu, 1),
            }
        )
    return canales, comparar, sum(r[1] for r in rows), sum(max(0.0, r[3]) for r in rows)


@router.get("/estadisticas/ventas-canal")
def stats_canal(
    periodo: Literal["dia", "ayer", "semana", "mes"] = "semana",
    _user: dict = Depends(require_admin),
):
    """Ventas y utilidades brutas por canal (barra Comparar canales)."""
    start, end = _period_bounds(periodo)
    q = _qty_sql()
    with get_conn() as conn:
        with conn.cursor() as cur:
            costos = _costos_ficha_map(cur)
            origen = "loyverse" if _has_loyverse_sales(cur, start, end) else "app"
            if origen == "loyverse":
                cur.execute(
                    """
                    select coalesce(v.canal, 'local') as canal,
                           coalesce(sum(l.price * l.quantity), 0)::float as ventas,
                           count(distinct v.receipt_number) as pedidos,
                           l.id_seleccionable,
                           coalesce(sum(l.quantity), 0)::float as und,
                           coalesce(sum(l.price * l.quantity), 0)::float as ventas_linea
                    from venta_loyverse v
                    join venta_loyverse_linea l on l.receipt_number = v.receipt_number
                    where v.receipt_date >= %s and v.receipt_date <= %s
                    group by coalesce(v.canal, 'local'), l.id_seleccionable
                    """,
                    (start, end),
                )
                by_canal: dict[str, list[float]] = {}
                for canal, _ventas, _pedidos, id_sel, und, ventas_linea in cur.fetchall():
                    slot = by_canal.setdefault(canal, [0.0, 0.0])
                    slot[0] += float(ventas_linea)
                    if id_sel and id_sel in costos:
                        slot[1] += max(
                            0.0,
                            float(ventas_linea) - costos[int(id_sel)] * float(und),
                        )
                cur.execute(
                    """
                    select coalesce(canal, 'local'), count(*)
                    from venta_loyverse
                    where receipt_date >= %s and receipt_date <= %s
                    group by coalesce(canal, 'local')
                    """,
                    (start, end),
                )
                pedidos_map = {r[0]: int(r[1]) for r in cur.fetchall()}
                rows = [
                    (c, vals[0], pedidos_map.get(c, 0), vals[1])
                    for c, vals in by_canal.items()
                ]
            else:
                cur.execute(
                    f"""
                    select coalesce(p.lugar, 'local') as canal,
                           coalesce(sum(d.precio_unitario * {q}), 0)::float as ventas,
                           d.id_seleccionable,
                           coalesce(sum({q}), 0)::float as und
                    from pedido p
                    join detalle_pedido d on d.id_pedido = p.id_pedido
                    where p.fecha >= %s and p.fecha <= %s
                      and p.estado not in ('anulado', 'cancelado')
                    group by coalesce(p.lugar, 'local'), d.id_seleccionable
                    """,
                    (start, end),
                )
                by_canal = {}
                for canal, ventas, id_sel, und in cur.fetchall():
                    slot = by_canal.setdefault(canal, [0.0, 0.0])
                    slot[0] += float(ventas)
                    if id_sel and id_sel in costos:
                        slot[1] += max(
                            0.0, float(ventas) - costos[int(id_sel)] * float(und)
                        )
                cur.execute(
                    """
                    select coalesce(lugar, 'local'), count(*)
                    from pedido
                    where fecha >= %s and fecha <= %s
                      and estado not in ('anulado', 'cancelado')
                    group by coalesce(lugar, 'local')
                    """,
                    (start, end),
                )
                pedidos_map = {r[0]: int(r[1]) for r in cur.fetchall()}
                rows = [
                    (c, vals[0], pedidos_map.get(c, 0), vals[1])
                    for c, vals in by_canal.items()
                ]

    canales, comparar, total_v, total_u = _agg_canal_buckets(rows)
    return {
        "periodo": periodo,
        "canales": canales,
        "comparar": comparar,
        "total_ventas": round(total_v, 2),
        "total_utilidades": round(total_u, 2),
        "origen": origen,
    }


@router.get("/estadisticas/ventas-plato-canal")
def stats_plato_canal(
    periodo: Literal["dia", "ayer", "semana", "mes"] = "semana",
    _user: dict = Depends(require_admin),
):
    """HU-005 - unidades por plato y canal (origen Loyverse si hay sync)."""
    start, end = _period_bounds(periodo)
    q = _qty_sql()
    with get_conn() as conn:
        with conn.cursor() as cur:
            origen = "loyverse" if _has_loyverse_sales(cur, start, end) else "app"
            if origen == "loyverse":
                cur.execute(
                    """
                    select l.item_name,
                           coalesce(v.canal, 'local') as canal,
                           coalesce(sum(l.quantity), 0)::float as unidades,
                           coalesce(sum(l.price * l.quantity), 0)::float as ventas
                    from venta_loyverse v
                    join venta_loyverse_linea l on l.receipt_number = v.receipt_number
                    where v.receipt_date >= %s and v.receipt_date <= %s
                    group by l.item_name, coalesce(v.canal, 'local')
                    having coalesce(sum(l.quantity), 0) > 0
                    order by unidades desc, l.item_name, canal
                    """,
                    (start, end),
                )
            else:
                cur.execute(
                    f"""
                    select s.nombre,
                           coalesce(p.lugar, 'local') as canal,
                           coalesce(sum({q}), 0)::float as unidades,
                           coalesce(sum(d.precio_unitario * {q}), 0)::float as ventas
                    from pedido p
                    join detalle_pedido d on d.id_pedido = p.id_pedido
                    join seleccionable s on s.id_seleccionable = d.id_seleccionable
                    where p.fecha >= %s and p.fecha <= %s
                      and p.estado not in ('anulado', 'cancelado')
                    group by s.nombre, coalesce(p.lugar, 'local')
                    having coalesce(sum({q}), 0) > 0
                    order by unidades desc, s.nombre, canal
                    """,
                    (start, end),
                )
            rows = cur.fetchall()
    filas = [
        {
            "plato": r[0],
            "canal": r[1],
            "unidades": r[2],
            "ventas": r[3],
        }
        for r in rows
    ]
    return {
        "periodo": periodo,
        "desde": start.isoformat(),
        "hasta": end.isoformat(),
        "filas": filas,
        "vacio": len(filas) == 0,
        "mensaje": "No hay ventas en este periodo." if not filas else None,
        "origen": origen,
    }


def _day_bounds_bogota(fecha: str | None = None) -> tuple[datetime, datetime, Any]:
    """Ventana del día calendario (UTC aprox. Pasto UTC-5)."""
    from datetime import date as date_cls

    if fecha:
        d = date_cls.fromisoformat(fecha)
    else:
        now_local = datetime.now(timezone.utc) - timedelta(hours=5)
        d = now_local.date()
    start = datetime(d.year, d.month, d.day, 5, 0, 0, tzinfo=timezone.utc)
    end = start + timedelta(days=1) - timedelta(microseconds=1)
    return start, end, d


def _build_cierre_payload(cur, start: datetime, end: datetime, d: Any) -> dict[str, Any]:
    """Arma ventas + consumo + movimientos + diferencias (HU-007)."""
    origen = "loyverse" if _has_loyverse_sales(cur, start, end) else "app"
    q = _qty_sql()

    if origen == "loyverse":
        cur.execute(
            """
            select coalesce(sum(total_money), 0)::float,
                   count(*),
                   coalesce(sum((
                     select coalesce(sum(l.quantity), 0)
                     from venta_loyverse_linea l
                     where l.receipt_number = v.receipt_number
                   )), 0)::float
            from venta_loyverse v
            where receipt_date >= %s and receipt_date <= %s
            """,
            (start, end),
        )
        ventas, n_pedidos, und = cur.fetchone()
        cur.execute(
            """
            select coalesce(canal, 'local'),
                   coalesce(sum(total_money), 0)::float,
                   count(*)
            from venta_loyverse
            where receipt_date >= %s and receipt_date <= %s
            group by coalesce(canal, 'local')
            """,
            (start, end),
        )
        por_canal = cur.fetchall()
        cur.execute(
            """
            select i.nombre, i.unidad, i.id_insumo,
                   coalesce(sum(dr.cantidad_receta * l.quantity), 0)::float,
                   coalesce(i.costo_unitario, 0)::float
            from venta_loyverse v
            join venta_loyverse_linea l on l.receipt_number = v.receipt_number
            join seleccionable s on s.id_seleccionable = l.id_seleccionable
            join producto p on p.id_seleccionable = s.id_seleccionable
            join detalle_receta dr on dr.id_producto = p.id_producto
            join insumo i on i.id_insumo = dr.id_insumo
            where v.receipt_date >= %s and v.receipt_date <= %s
            group by i.id_insumo, i.nombre, i.unidad, i.costo_unitario
            """,
            (start, end),
        )
        esperado_rows = cur.fetchall()
    else:
        cur.execute(
            f"""
            select coalesce(sum(d.precio_unitario * {q}), 0)::float,
                   count(distinct p.id_pedido),
                   coalesce(sum({q}), 0)::float
            from pedido p
            join detalle_pedido d on d.id_pedido = p.id_pedido
            where p.fecha >= %s and p.fecha <= %s
              and p.estado not in ('anulado', 'cancelado')
            """,
            (start, end),
        )
        ventas, n_pedidos, und = cur.fetchone()
        cur.execute(
            f"""
            select coalesce(p.lugar, 'local'),
                   coalesce(sum(d.precio_unitario * {q}), 0)::float,
                   count(distinct p.id_pedido)
            from pedido p
            join detalle_pedido d on d.id_pedido = p.id_pedido
            where p.fecha >= %s and p.fecha <= %s
              and p.estado not in ('anulado', 'cancelado')
            group by coalesce(p.lugar, 'local')
            """,
            (start, end),
        )
        por_canal = cur.fetchall()
        cur.execute(
            f"""
            select i.nombre, i.unidad, i.id_insumo,
                   coalesce(sum(dr.cantidad_receta * {q}), 0)::float,
                   coalesce(i.costo_unitario, 0)::float
            from pedido p
            join detalle_pedido d on d.id_pedido = p.id_pedido
            join producto pr on pr.id_seleccionable = d.id_seleccionable
            join detalle_receta dr on dr.id_producto = pr.id_producto
            join insumo i on i.id_insumo = dr.id_insumo
            where p.fecha >= %s and p.fecha <= %s
              and p.estado not in ('anulado', 'cancelado')
            group by i.id_insumo, i.nombre, i.unidad, i.costo_unitario
            """,
            (start, end),
        )
        esperado_rows = cur.fetchall()

    # Salidas registradas (Loyverse sync + correcciones tipo salida)
    cur.execute(
        """
        select i.id_insumo, i.nombre, i.unidad,
               coalesce(sum(m.cantidad), 0)::float
        from movimiento_stock m
        join insumo i on i.id_insumo = m.id_insumo
        where m.creado_en >= %s and m.creado_en <= %s
          and m.tipo like 'salida%%'
        group by i.id_insumo, i.nombre, i.unidad
        """,
        (start, end),
    )
    registrado_map = {r[0]: r for r in cur.fetchall()}

    cur.execute(
        """
        select i.nombre, i.unidad, coalesce(sum(l.cantidad), 0)::float
        from lote l
        join insumo i on i.id_insumo = l.id_insumo
        where l.fecha >= %s::date and l.fecha <= %s::date
        group by i.nombre, i.unidad
        having coalesce(sum(l.cantidad), 0) > 0
        order by 3 desc
        """,
        (d, d),
    )
    entradas = cur.fetchall()

    cur.execute(
        """
        select count(*), coalesce(sum(abs(cantidad)), 0)::float
        from modificacion_pedido mp
        where mp.creado_en >= %s and mp.creado_en <= %s
        """,
        (start, end),
    )
    n_corr, qty_corr = cur.fetchone()

    cur.execute(
        """
        select count(*), coalesce(sum(cantidad), 0)::float
        from movimiento_stock
        where creado_en >= %s and creado_en <= %s
        """,
        (start, end),
    )
    n_mov, qty_mov = cur.fetchone()

    diferencias = []
    for row in esperado_rows:
        nombre, unidad, id_insumo, esperado = row[0], row[1], row[2], row[3]
        reg = registrado_map.get(id_insumo)
        registrado = float(reg[3]) if reg else 0.0
        diff = round(registrado - float(esperado), 3)
        diferencias.append(
            {
                "insumo": nombre,
                "unidad": unidad,
                "esperado": float(esperado),
                "registrado": registrado,
                "diferencia": diff,
                "cuadra": abs(diff) < 0.001,
            }
        )
    # Insumos con salida registrada pero sin esperado (p.ej. sin ficha)
    esperado_ids = {r[2] for r in esperado_rows}
    for id_insumo, nombre, unidad, registrado in registrado_map.values():
        if id_insumo in esperado_ids:
            continue
        diferencias.append(
            {
                "insumo": nombre,
                "unidad": unidad,
                "esperado": 0.0,
                "registrado": float(registrado),
                "diferencia": float(registrado),
                "cuadra": abs(float(registrado)) < 0.001,
            }
        )
    diferencias.sort(key=lambda x: abs(x["diferencia"]), reverse=True)
    hay_descuadre = any(not x["cuadra"] for x in diferencias)

    return {
        "fecha": d.isoformat(),
        "origen": origen,
        "ventas_netas": float(ventas or 0),
        "pedidos": int(n_pedidos or 0),
        "unidades": float(und or 0),
        "canales": [
            {"canal": r[0], "ventas": float(r[1]), "pedidos": int(r[2])} for r in por_canal
        ],
        "consumo_insumos": [
            {
                "insumo": r[0],
                "unidad": r[1],
                "cantidad": float(r[3]),
                "costo": round(float(r[3]) * float(r[4] if len(r) > 4 else 0), 0),
            }
            for r in esperado_rows
        ],
        "entradas": [
            {"insumo": r[0], "unidad": r[1], "cantidad": float(r[2])} for r in entradas
        ],
        "correcciones": {
            "movimientos": int(n_corr or 0),
            "cantidad_ajustada": float(qty_corr or 0),
        },
        "movimientos_inventario": {
            "cantidad": int(n_mov or 0),
            "total_unidades": float(qty_mov or 0),
        },
        "diferencias": diferencias[:40],
        "dia_cuadra": not hay_descuadre,
        "vacio": int(n_pedidos or 0) == 0,
        "mensaje": (
            None
            if int(n_pedidos or 0) > 0
            else "No se pudieron cargar las ventas de este día."
        ),
        "nota": (
            "Cierre = ventas Loyverse (o app) + correcciones + movimientos. "
            "Diferencia = salida registrada − consumo esperado por ficha. "
            "Conteo físico semanal = HU-015."
        ),
    }


@router.get("/estadisticas/cierre-dia")
def stats_cierre_dia(
    fecha: str | None = Query(None),
    _user: dict = Depends(require_admin),
):
    """HU-007 - ventas + consumo + movimientos + diferencias del día."""
    try:
        start, end, d = _day_bounds_bogota(fecha)
    except ValueError as exc:
        raise HTTPException(400, "Fecha inválida (use YYYY-MM-DD)") from exc
    try:
        with get_conn() as conn:
            with conn.cursor() as cur:
                payload = _build_cierre_payload(cur, start, end, d)
                cur.execute(
                    """
                    select id_cierre, abierto_en, cerrado_en, duracion_minutos, actor_sub
                    from cierre_dia where fecha = %s
                    """,
                    (d,),
                )
                ses = cur.fetchone()
    except Exception as exc:  # noqa: BLE001
        return {
            "fecha": fecha or datetime.now(timezone.utc).date().isoformat(),
            "vacio": True,
            "mensaje": "No se pudieron cargar las ventas de este día.",
            "error": type(exc).__name__,
            "ventas_netas": 0,
            "pedidos": 0,
            "unidades": 0,
            "canales": [],
            "consumo_insumos": [],
            "entradas": [],
            "correcciones": {"movimientos": 0, "cantidad_ajustada": 0},
            "movimientos_inventario": {"cantidad": 0, "total_unidades": 0},
            "diferencias": [],
            "dia_cuadra": True,
            "nota": "",
            "sesion": None,
        }
    payload["sesion"] = (
        {
            "id_cierre": ses[0],
            "abierto_en": ses[1].isoformat() if ses[1] else None,
            "cerrado_en": ses[2].isoformat() if ses[2] else None,
            "duracion_minutos": float(ses[3]) if ses[3] is not None else None,
            "actor_sub": ses[4],
            "abierto": ses[2] is None,
        }
        if ses
        else None
    )
    return payload


@router.post("/estadisticas/cierre-dia/abrir")
def abrir_cierre_dia(
    fecha: str | None = Query(None),
    user: dict = Depends(require_admin),
):
    """Inicia el cronómetro del cierre (HU-007 - medir minutos)."""
    try:
        _, _, d = _day_bounds_bogota(fecha)
    except ValueError as exc:
        raise HTTPException(400, "Fecha inválida (use YYYY-MM-DD)") from exc
    actor = str(user.get("sub") or user.get("email") or "")[:128] or None
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                insert into cierre_dia (fecha, abierto_en, actor_sub)
                values (%s, now(), %s)
                on conflict (fecha) do update set
                  abierto_en = excluded.abierto_en,
                  cerrado_en = null,
                  duracion_minutos = null,
                  actor_sub = excluded.actor_sub,
                  resumen_json = null
                returning id_cierre, abierto_en
                """,
                (d, actor),
            )
            row = cur.fetchone()
            conn.commit()
    return {
        "fecha": d.isoformat(),
        "id_cierre": row[0],
        "abierto_en": row[1].isoformat(),
        "mensaje": "Cierre abierto. Cuando termines, pulsa Cerrar día.",
    }


@router.post("/estadisticas/cierre-dia/cerrar")
def cerrar_cierre_dia(
    fecha: str | None = Query(None),
    user: dict = Depends(require_admin),
):
    """Congela el resumen del día y guarda duración en minutos."""
    try:
        start, end, d = _day_bounds_bogota(fecha)
    except ValueError as exc:
        raise HTTPException(400, "Fecha inválida (use YYYY-MM-DD)") from exc
    actor = str(user.get("sub") or user.get("email") or "")[:128] or None
    with get_conn() as conn:
        with conn.cursor() as cur:
            payload = _build_cierre_payload(cur, start, end, d)
            cur.execute(
                "select id_cierre, abierto_en from cierre_dia where fecha = %s",
                (d,),
            )
            ses = cur.fetchone()
            if not ses:
                cur.execute(
                    """
                    insert into cierre_dia (fecha, abierto_en, actor_sub)
                    values (%s, now() - interval '1 minute', %s)
                    returning id_cierre, abierto_en
                    """,
                    (d, actor),
                )
                ses = cur.fetchone()
            abierto_en = ses[1]
            cerrado_en = datetime.now(timezone.utc)
            mins = round((cerrado_en - abierto_en).total_seconds() / 60.0, 2)
            import json

            cur.execute(
                """
                update cierre_dia
                set cerrado_en = %s,
                    duracion_minutos = %s,
                    actor_sub = coalesce(%s, actor_sub),
                    resumen_json = %s::jsonb
                where id_cierre = %s
                returning id_cierre, abierto_en, cerrado_en, duracion_minutos
                """,
                (cerrado_en, mins, actor, json.dumps(payload), ses[0]),
            )
            out = cur.fetchone()
            conn.commit()
    return {
        "fecha": d.isoformat(),
        "id_cierre": out[0],
        "abierto_en": out[1].isoformat(),
        "cerrado_en": out[2].isoformat(),
        "duracion_minutos": float(out[3]),
        "resumen": payload,
        "mensaje": f"Cierre guardado en {float(out[3]):.1f} minutos.",
    }


@router.get("/estadisticas/consumo-insumos")
def stats_consumo_insumos(
    periodo: Literal["dia", "ayer", "semana", "mes"] = "dia",
    _user: dict = Depends(require_admin),
):
    """Consumo estimado por fichas en el periodo (Loyverse + app, misma fuente PC/móvil)."""
    start, end = _period_bounds(periodo)
    q = _qty_sql()
    merged: dict[tuple[str, str], dict[str, float | str]] = {}

    def _add_rows(rows: list) -> None:
        for r in rows:
            nombre, unidad, cant, costo_u = r[0], r[1], float(r[2] or 0), float(r[3] or 0)
            if cant <= 0:
                continue
            key = (nombre, unidad)
            prev = merged.get(key)
            if prev:
                prev["cantidad"] = float(prev["cantidad"]) + cant
                prev["costo"] = float(prev["costo"]) + cant * costo_u
            else:
                merged[key] = {
                    "insumo": nombre,
                    "unidad": unidad,
                    "cantidad": cant,
                    "costo": cant * costo_u,
                }

    with get_conn() as conn:
        with conn.cursor() as cur:
            has_lv = _has_loyverse_sales(cur, start, end)
            cur.execute(
                """
                select i.nombre, i.unidad,
                       coalesce(sum(dr.cantidad_receta * l.quantity), 0)::float,
                       coalesce(i.costo_unitario, 0)::float
                from venta_loyverse v
                join venta_loyverse_linea l on l.receipt_number = v.receipt_number
                join producto p on p.id_seleccionable = l.id_seleccionable
                join detalle_receta dr on dr.id_producto = p.id_producto
                join insumo i on i.id_insumo = dr.id_insumo
                where v.receipt_date >= %s and v.receipt_date <= %s
                group by i.id_insumo, i.nombre, i.unidad, i.costo_unitario
                """,
                (start, end),
            )
            _add_rows(cur.fetchall())
            cur.execute(
                f"""
                select i.nombre, i.unidad,
                       coalesce(sum(dr.cantidad_receta * {q}), 0)::float,
                       coalesce(i.costo_unitario, 0)::float
                from pedido p
                join detalle_pedido d on d.id_pedido = p.id_pedido
                join producto pr on pr.id_seleccionable = d.id_seleccionable
                join detalle_receta dr on dr.id_producto = pr.id_producto
                join insumo i on i.id_insumo = dr.id_insumo
                where p.fecha >= %s and p.fecha <= %s
                  and p.estado not in ('anulado', 'cancelado')
                group by i.id_insumo, i.nombre, i.unidad, i.costo_unitario
                """,
                (start, end),
            )
            _add_rows(cur.fetchall())
            origen = "loyverse+app" if has_lv else "app"

    insumos = [
        {
            "insumo": str(v["insumo"]),
            "unidad": str(v["unidad"]),
            "cantidad": float(v["cantidad"]),
            "costo": round(float(v["costo"]), 0),
        }
        for v in merged.values()
    ]
    insumos.sort(key=lambda x: x["cantidad"], reverse=True)
    costo_total = round(sum(x["costo"] for x in insumos), 0)
    return {
        "periodo": periodo,
        "origen": origen,
        "insumos": insumos,
        "costo_total": costo_total,
        "vacio": len(insumos) == 0,
        "mensaje": "No hay consumo estimado en este periodo." if not insumos else None,
    }


@router.get("/estadisticas/margen-plato")
def stats_margen(
    periodo: Literal["dia", "ayer", "semana", "mes"] = "semana",
    _user: dict = Depends(require_admin),
):
    """HU-006 - margen = (precio - costo_ficha) / precio."""
    start, end = _period_bounds(periodo)
    q = _qty_sql()
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                f"""
                select s.id_seleccionable, s.nombre, s.precio::float,
                       coalesce(sum({q}), 0)::float as unidades
                from seleccionable s
                left join detalle_pedido d on d.id_seleccionable = s.id_seleccionable
                left join pedido p on p.id_pedido = d.id_pedido
                  and p.fecha >= %s and p.fecha <= %s
                  and p.estado not in ('anulado', 'cancelado')
                group by s.id_seleccionable, s.nombre, s.precio
                order by unidades desc, s.nombre
                """,
                (start, end),
            )
            platos = cur.fetchall()
            cur.execute(
                """
                select p.id_seleccionable,
                       coalesce(sum(dr.cantidad_receta * i.costo_unitario), 0)::float
                from producto p
                join detalle_receta dr on dr.id_producto = p.id_producto
                join insumo i on i.id_insumo = dr.id_insumo
                group by p.id_seleccionable
                """
            )
            costos = {r[0]: r[1] for r in cur.fetchall()}

    out = []
    for id_sel, nombre, precio, und in platos:
        if id_sel not in costos:
            out.append(
                {
                    "id_seleccionable": id_sel,
                    "nombre": nombre,
                    "precio": precio,
                    "unidades": und,
                    "tiene_ficha": False,
                    "mensaje": "Este plato no tiene ficha de receta. No se puede calcular el margen.",
                }
            )
            continue
        costo_ins = costos[id_sel]
        costo_ficha = costo_ins * (1 + MO_PCT) * (1 + PACK_PCT)
        margen = (precio - costo_ficha) / precio if precio else 0
        out.append(
            {
                "id_seleccionable": id_sel,
                "nombre": nombre,
                "precio": precio,
                "unidades": und,
                "tiene_ficha": True,
                "costo_insumos": round(costo_ins, 2),
                "costo_ficha": round(costo_ficha, 2),
                "margen_pct": round(100 * margen, 1),
                "utilidad_unitaria": round(precio - costo_ficha, 2),
                "supuesto": f"mano_obra={MO_PCT:.0%}, empaque={PACK_PCT:.0%}",
            }
        )
    return {"periodo": periodo, "platos": out}


@router.get("/precios/historial")
def historial_precios(
    id_seleccionable: int | None = None,
    _user: dict = Depends(require_admin),
):
    """Tabla 10 - precios en el tiempo (seed + cambios futuros)."""
    with get_conn() as conn:
        with conn.cursor() as cur:
            if id_seleccionable:
                cur.execute(
                    """
                    select h.id_historial, h.id_seleccionable, s.nombre,
                           h.precio_anterior::float, h.precio_nuevo::float,
                           h.motivo, h.registrado_en
                    from historial_precio h
                    join seleccionable s on s.id_seleccionable = h.id_seleccionable
                    where h.id_seleccionable = %s
                    order by h.registrado_en desc
                    """,
                    (id_seleccionable,),
                )
            else:
                cur.execute(
                    """
                    select h.id_historial, h.id_seleccionable, s.nombre,
                           h.precio_anterior::float, h.precio_nuevo::float,
                           h.motivo, h.registrado_en
                    from historial_precio h
                    join seleccionable s on s.id_seleccionable = h.id_seleccionable
                    order by h.registrado_en desc
                    limit 100
                    """
                )
            rows = cur.fetchall()
    return [
        {
            "id_historial": r[0],
            "id_seleccionable": r[1],
            "nombre": r[2],
            "precio_anterior": r[3],
            "precio_nuevo": r[4],
            "motivo": r[5],
            "registrado_en": r[6],
        }
        for r in rows
    ]


@router.get("/correcciones")
def listar_correcciones(
    _user: dict = Depends(require_admin),
):
    """Historial de correcciones HU-010."""
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                select m.id_modificacion_pedido, m.id_detalle, m.id_insumo,
                       m.tipo, m.cantidad::float, m.creado_en, m.actor_sub,
                       m.cantidad_anterior::float, m.nota,
                       i.nombre, s.nombre, p.numero_pedido
                from modificacion_pedido m
                join insumo i on i.id_insumo = m.id_insumo
                join detalle_pedido d on d.id_detalle = m.id_detalle
                join seleccionable s on s.id_seleccionable = d.id_seleccionable
                join pedido p on p.id_pedido = d.id_pedido
                order by m.creado_en desc
                limit 100
                """
            )
            rows = cur.fetchall()
    return [
        {
            "id": r[0],
            "id_detalle": r[1],
            "id_insumo": r[2],
            "tipo": r[3],
            "cantidad": r[4],
            "creado_en": r[5],
            "actor_sub": r[6],
            "cantidad_anterior": r[7],
            "nota": r[8],
            "insumo": r[9],
            "plato": r[10],
            "numero_pedido": r[11],
        }
        for r in rows
    ]


@router.get("/productos")
def listar_productos_ficha(_user: dict = Depends(require_admin)):
    """Platos/combos con id_producto para editar fichas."""
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                select p.id_producto, s.id_seleccionable, s.nombre, s.tipo,
                       s.precio::float,
                       (select count(*) from detalle_receta dr
                        where dr.id_producto = p.id_producto) as n_insumos
                from producto p
                join seleccionable s on s.id_seleccionable = p.id_seleccionable
                order by s.nombre
                """
            )
            rows = cur.fetchall()
    return [
        {
            "id_producto": r[0],
            "id_seleccionable": r[1],
            "nombre": r[2],
            "tipo": r[3],
            "precio": r[4],
            "n_insumos": r[5],
        }
        for r in rows
    ]


@router.get("/productos/{id_producto}/receta")
def get_receta(id_producto: int, _user: dict = Depends(require_admin)):
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                select p.id_producto, s.nombre
                from producto p
                join seleccionable s on s.id_seleccionable = p.id_seleccionable
                where p.id_producto = %s
                """,
                (id_producto,),
            )
            prod = cur.fetchone()
            if not prod:
                raise HTTPException(404, "Producto no encontrado")
            cur.execute(
                """
                select i.id_insumo, i.nombre, i.unidad, dr.cantidad_receta::float,
                       i.costo_unitario::float,
                       coalesce(dr.modo_porcion, 'fijo')
                from detalle_receta dr
                join insumo i on i.id_insumo = dr.id_insumo
                where dr.id_producto = %s
                order by i.nombre
                """,
                (id_producto,),
            )
            lineas = cur.fetchall()
            cur.execute(
                """
                select id_insumo, nombre, unidad, costo_unitario::float
                from insumo order by nombre
                """
            )
            insumos = cur.fetchall()
    return {
        "id_producto": prod[0],
        "nombre": prod[1],
        "lineas": [
            {
                "id_insumo": l[0],
                "nombre": l[1],
                "unidad": l[2],
                "cantidad_receta": l[3],
                "costo_unitario": l[4],
                "modo_porcion": l[5],
            }
            for l in lineas
        ],
        "insumos_disponibles": [
            {
                "id_insumo": i[0],
                "nombre": i[1],
                "unidad": i[2],
                "costo_unitario": i[3],
            }
            for i in insumos
        ],
    }


@router.get("/productos/{id_producto}/receta/historial")
def get_receta_historial(
    id_producto: int,
    limit: int = Query(40, ge=1, le=200),
    _user: dict = Depends(require_admin),
):
    """HU-008 - cambios de gramaje / modo de porción."""
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "select id_producto from producto where id_producto = %s",
                (id_producto,),
            )
            if not cur.fetchone():
                raise HTTPException(404, "Producto no encontrado")
            cur.execute(
                """
                select h.id_historial, h.id_insumo, i.nombre, i.unidad,
                       h.cantidad_anterior::float, h.cantidad_nueva::float,
                       h.modo_anterior, h.modo_nuevo,
                       h.registrado_en, h.actor_sub
                from historial_receta h
                join insumo i on i.id_insumo = h.id_insumo
                where h.id_producto = %s
                order by h.registrado_en desc, h.id_historial desc
                limit %s
                """,
                (id_producto, limit),
            )
            rows = cur.fetchall()
    return [
        {
            "id_historial": r[0],
            "id_insumo": r[1],
            "insumo": r[2],
            "unidad": r[3],
            "cantidad_anterior": r[4],
            "cantidad_nueva": r[5],
            "modo_anterior": r[6],
            "modo_nuevo": r[7],
            "registrado_en": r[8].isoformat() if r[8] else None,
            "actor_sub": r[9],
        }
        for r in rows
    ]


@router.put("/productos/{id_producto}/receta")
def put_receta(
    id_producto: int,
    body: RecetaPutIn,
    user: dict = Depends(require_admin),
):
    """Reemplaza la ficha y deja el cambio de gramaje en historial (HU-008)."""
    actor = str(user.get("sub") or user.get("email") or "")[:128] or None
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "select id_producto from producto where id_producto = %s",
                (id_producto,),
            )
            if not cur.fetchone():
                raise HTTPException(404, "Producto no encontrado")

            seen: set[int] = set()
            for linea in body.lineas:
                if not linea.id_insumo or linea.cantidad_receta is None:
                    raise HTTPException(
                        400, "Falta el insumo, la cantidad o la unidad."
                    )
                if linea.cantidad_receta <= 0:
                    raise HTTPException(
                        400, "Falta el insumo, la cantidad o la unidad."
                    )
                if linea.id_insumo in seen:
                    raise HTTPException(400, "Insumo duplicado en la ficha")
                seen.add(linea.id_insumo)
                cur.execute(
                    "select unidad from insumo where id_insumo = %s",
                    (linea.id_insumo,),
                )
                row_u = cur.fetchone()
                if not row_u:
                    raise HTTPException(400, "Falta el insumo, la cantidad o la unidad.")
                if not (row_u[0] or "").strip():
                    raise HTTPException(400, "Falta el insumo, la cantidad o la unidad.")

            cur.execute(
                """
                select id_insumo, cantidad_receta::float,
                       coalesce(modo_porcion, 'fijo')
                from detalle_receta
                where id_producto = %s
                """,
                (id_producto,),
            )
            prev = {r[0]: (r[1], r[2]) for r in cur.fetchall()}
            new_map = {
                l.id_insumo: (float(l.cantidad_receta), l.modo_porcion)
                for l in body.lineas
            }

            all_ids = set(prev) | set(new_map)
            for id_insumo in all_ids:
                old = prev.get(id_insumo)
                new = new_map.get(id_insumo)
                if old == new:
                    continue
                cur.execute(
                    """
                    insert into historial_receta (
                      id_producto, id_insumo,
                      cantidad_anterior, cantidad_nueva,
                      modo_anterior, modo_nuevo, actor_sub
                    ) values (%s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        id_producto,
                        id_insumo,
                        old[0] if old else None,
                        new[0] if new else None,
                        old[1] if old else None,
                        new[1] if new else None,
                        actor,
                    ),
                )

            cur.execute(
                "delete from detalle_receta where id_producto = %s", (id_producto,)
            )
            for linea in body.lineas:
                cur.execute(
                    """
                    insert into detalle_receta (
                      id_producto, id_insumo, cantidad_receta, modo_porcion
                    ) values (%s, %s, %s, %s)
                    """,
                    (
                        id_producto,
                        linea.id_insumo,
                        linea.cantidad_receta,
                        linea.modo_porcion,
                    ),
                )
            conn.commit()
    return get_receta(id_producto, user)
