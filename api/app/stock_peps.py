"""
PEPS: primeras entradas, primeras salidas.
Al descontar, baja primero lotes con fecha (y id) más antiguos.

RNF-20: todo cambio de stock deja fila en movimiento_stock (fecha/hora/actor);
no se borran movimientos — se compensan con otro (reponer / revertir).
"""

from __future__ import annotations

from typing import Any


def insert_movimiento(
    cur,
    *,
    id_insumo: int,
    tipo: str,
    cantidad: float,
    actor_sub: str | None = None,
    nota: str | None = None,
    turno: str | None = None,
    receipt_number: str | None = None,
    item_name: str | None = None,
    id_movimiento_origen: int | None = None,
) -> int:
    """Inserta movimiento de auditoría y devuelve id_movimiento."""
    cur.execute(
        """
        insert into movimiento_stock
          (id_insumo, tipo, cantidad, receipt_number, item_name, turno,
           actor_sub, nota, id_movimiento_origen)
        values (%s, %s, %s, %s, %s, %s, %s, %s, %s)
        returning id_movimiento
        """,
        (
            id_insumo,
            tipo,
            float(cantidad),
            receipt_number,
            item_name,
            turno,
            actor_sub,
            nota,
            id_movimiento_origen,
        ),
    )
    return int(cur.fetchone()[0])


def descontar_insumo_peps(
    cur,
    id_insumo: int,
    cantidad: float,
    *,
    tipo: str,
    actor_sub: str | None = None,
    nota: str | None = None,
    turno: str | None = None,
    receipt_number: str | None = None,
    item_name: str | None = None,
    id_movimiento_origen: int | None = None,
) -> list[dict[str, Any]]:
    """
    Baja `cantidad` del insumo y consume lotes PEPS (cantidad_restante).
    También registra movimiento_stock.
    """
    qty = float(cantidad)
    if qty <= 0:
        return []

    cur.execute(
        """
        update insumo
        set cantidad_actual = cantidad_actual - %s
        where id_insumo = %s
        """,
        (qty, id_insumo),
    )

    cur.execute(
        """
        select id_lote, coalesce(cantidad_restante, cantidad)::float, fecha
        from lote
        where id_insumo = %s
          and coalesce(cantidad_restante, cantidad) > 0
        order by fecha asc, id_lote asc
        for update
        """,
        (id_insumo,),
    )
    lotes = cur.fetchall()
    restante = qty
    consumos: list[dict[str, Any]] = []
    for id_lote, disp, fecha in lotes:
        if restante <= 0:
            break
        toma = min(float(disp), restante)
        cur.execute(
            """
            update lote
            set cantidad_restante = coalesce(cantidad_restante, cantidad) - %s
            where id_lote = %s
            """,
            (toma, id_lote),
        )
        consumos.append(
            {
                "id_lote": id_lote,
                "cantidad": toma,
                "fecha": fecha.isoformat() if hasattr(fecha, "isoformat") else str(fecha),
            }
        )
        restante -= toma

    nota_final = nota or ""
    if consumos:
        detalle = ", ".join(f"L{c['id_lote']}−{c['cantidad']}" for c in consumos)
        nota_final = (nota_final + " - PEPS " + detalle).strip(" - ")
    if restante > 0.0005:
        nota_final = (
            f"{nota_final} - sin lote para {round(restante, 3)} (solo stock agregado)"
        ).strip(" - ")

    insert_movimiento(
        cur,
        id_insumo=id_insumo,
        tipo=tipo,
        cantidad=qty,
        actor_sub=actor_sub,
        nota=nota_final or None,
        turno=turno,
        receipt_number=receipt_number,
        item_name=item_name,
        id_movimiento_origen=id_movimiento_origen,
    )
    return consumos


def reponer_insumo(
    cur,
    id_insumo: int,
    cantidad: float,
    *,
    tipo: str = "entrada_reposicion",
    actor_sub: str | None = None,
    nota: str | None = None,
    turno: str | None = None,
    receipt_number: str | None = None,
    item_name: str | None = None,
    id_movimiento_origen: int | None = None,
) -> int:
    """
    Sube stock y deja movimiento de auditoría (RNF-20 / RNF-21).
    Devuelve al lote más reciente; si no hay lote, solo stock agregado.
    """
    qty = float(cantidad)
    if qty <= 0:
        return 0

    cur.execute(
        """
        update insumo
        set cantidad_actual = cantidad_actual + %s
        where id_insumo = %s
        """,
        (qty, id_insumo),
    )
    cur.execute(
        """
        update lote
        set cantidad_restante = coalesce(cantidad_restante, 0) + %s
        where id_lote = (
          select id_lote from lote
          where id_insumo = %s
          order by fecha desc, id_lote desc
          limit 1
        )
        """,
        (qty, id_insumo),
    )
    return insert_movimiento(
        cur,
        id_insumo=id_insumo,
        tipo=tipo,
        cantidad=qty,
        actor_sub=actor_sub,
        nota=nota,
        turno=turno,
        receipt_number=receipt_number,
        item_name=item_name,
        id_movimiento_origen=id_movimiento_origen,
    )
