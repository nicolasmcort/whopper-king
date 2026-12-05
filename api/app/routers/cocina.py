"""
Cocina: producción del turno (HU-011) y merma (HU-012).
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from ..auth import require_cocina, user_email
from ..db import get_conn
from ..stock_peps import descontar_insumo_peps

router = APIRouter(prefix="/cocina", tags=["cocina"])

MotivoMerma = Literal["salsa", "corte", "otro"]
AsumeCosto = Literal["cocinero", "administracion"]


def _now_bogota() -> datetime:
    """Hora local Colombia (UTC−5, sin depender de tzdata)."""
    return datetime.now(timezone.utc) - timedelta(hours=5)


def _turno_ahora(now: datetime | None = None) -> str:
    dt = now or _now_bogota()
    h = dt.hour
    if h < 12:
        return "manana"
    if h < 18:
        return "tarde"
    return "noche"


def _actor(user: dict[str, Any]) -> str | None:
    return str(user.get("sub") or user_email(user) or "")[:128] or None


class ProduccionIn(BaseModel):
    id_insumo_origen: int
    cantidad_salida: float = Field(gt=0)
    id_insumo_preparado: int | None = None
    cantidad_entrada: float | None = Field(default=None, gt=0)
    turno: str | None = None
    nota: str | None = None


class MermaIn(BaseModel):
    id_insumo: int
    cantidad: float = Field(gt=0)
    motivo: MotivoMerma
    asume_costo: AsumeCosto
    turno: str | None = None
    nota: str | None = None


@router.get("/turno")
def cocina_turno(_user: dict = Depends(require_cocina)):
    now = _now_bogota()
    return {
        "fecha": now.date().isoformat(),
        "turno": _turno_ahora(now),
        "hora_local": now.strftime("%H:%M"),
    }


@router.get("/hoy")
def cocina_hoy(
    fecha: str | None = Query(None),
    _user: dict = Depends(require_cocina),
):
    """Listado del día: producciones + mermas."""
    try:
        d = (
            datetime.strptime(fecha, "%Y-%m-%d").date()
            if fecha
            else _now_bogota().date()
        )
    except ValueError as exc:
        raise HTTPException(400, "Fecha inválida (use YYYY-MM-DD)") from exc

    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                select p.id_produccion, p.turno, p.cantidad_salida, p.cantidad_entrada,
                       p.actor_sub, p.creado_en,
                       o.nombre, o.unidad,
                       prep.nombre, prep.unidad
                from produccion_turno p
                join insumo o on o.id_insumo = p.id_insumo_origen
                left join insumo prep on prep.id_insumo = p.id_insumo_preparado
                where p.fecha = %s
                order by p.creado_en desc
                """,
                (d,),
            )
            prod_rows = cur.fetchall()
            cur.execute(
                """
                select m.id_merma, m.turno, m.cantidad, m.motivo, m.asume_costo,
                       m.costo_estimado::float, m.actor_sub, m.creado_en,
                       i.nombre, i.unidad
                from merma m
                join insumo i on i.id_insumo = m.id_insumo
                where m.fecha = %s
                order by m.creado_en desc
                """,
                (d,),
            )
            merma_rows = cur.fetchall()

    return {
        "fecha": d.isoformat(),
        "producciones": [
            {
                "id": r[0],
                "turno": r[1],
                "cantidad_salida": float(r[2]),
                "cantidad_entrada": float(r[3]) if r[3] is not None else None,
                "actor_sub": r[4],
                "creado_en": r[5].isoformat() if r[5] else None,
                "insumo_origen": r[6],
                "unidad_origen": r[7],
                "insumo_preparado": r[8],
                "unidad_preparado": r[9],
            }
            for r in prod_rows
        ],
        "mermas": [
            {
                "id": r[0],
                "turno": r[1],
                "cantidad": float(r[2]),
                "motivo": r[3],
                "asume_costo": r[4],
                "costo_estimado": float(r[5] or 0),
                "actor_sub": r[6],
                "creado_en": r[7].isoformat() if r[7] else None,
                "insumo": r[8],
                "unidad": r[9],
            }
            for r in merma_rows
        ],
        "merma_total_pesos": round(sum(float(r[5] or 0) for r in merma_rows), 2),
    }


@router.post("/produccion")
def registrar_produccion(body: ProduccionIn, user: dict = Depends(require_cocina)):
    """HU-011 - baja granel; si aplica, entra lo preparado."""
    if body.id_insumo_preparado is not None and (
        body.cantidad_entrada is None or body.cantidad_entrada <= 0
    ):
        raise HTTPException(400, "Indique la cantidad de lo preparado.")
    if body.id_insumo_preparado is None and body.cantidad_entrada:
        raise HTTPException(400, "Indique el insumo preparado.")

    turno = (body.turno or _turno_ahora()).strip() or _turno_ahora()
    actor = _actor(user)
    now = datetime.now(timezone.utc)
    fecha = _now_bogota().date()

    try:
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "select nombre, unidad, cantidad_actual from insumo where id_insumo = %s",
                    (body.id_insumo_origen,),
                )
                origen = cur.fetchone()
                if not origen:
                    raise HTTPException(404, "No se encontró el insumo a granel.")

                descontar_insumo_peps(
                    cur,
                    body.id_insumo_origen,
                    body.cantidad_salida,
                    tipo="salida_produccion",
                    actor_sub=actor,
                    nota=body.nota,
                    turno=turno,
                )

                prep_nombre = None
                if body.id_insumo_preparado is not None and body.cantidad_entrada:
                    cur.execute(
                        "select nombre from insumo where id_insumo = %s",
                        (body.id_insumo_preparado,),
                    )
                    prep = cur.fetchone()
                    if not prep:
                        raise HTTPException(404, "No se encontró el insumo preparado.")
                    prep_nombre = prep[0]
                    cur.execute(
                        """
                        update insumo
                        set cantidad_actual = cantidad_actual + %s
                        where id_insumo = %s
                        """,
                        (body.cantidad_entrada, body.id_insumo_preparado),
                    )
                    cur.execute(
                        """
                        insert into movimiento_stock
                          (id_insumo, tipo, cantidad, turno, actor_sub, nota, creado_en)
                        values (%s, 'entrada_produccion', %s, %s, %s, %s, %s)
                        """,
                        (
                            body.id_insumo_preparado,
                            body.cantidad_entrada,
                            turno,
                            actor,
                            body.nota,
                            now,
                        ),
                    )

                cur.execute(
                    """
                    insert into produccion_turno
                      (fecha, turno, id_insumo_origen, cantidad_salida,
                       id_insumo_preparado, cantidad_entrada, actor_sub, nota)
                    values (%s, %s, %s, %s, %s, %s, %s, %s)
                    returning id_produccion
                    """,
                    (
                        fecha,
                        turno,
                        body.id_insumo_origen,
                        body.cantidad_salida,
                        body.id_insumo_preparado,
                        body.cantidad_entrada,
                        actor,
                        body.nota,
                    ),
                )
                pid = cur.fetchone()[0]
                conn.commit()
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            500,
            "No se pudo registrar la producción. Intente de nuevo.",
        ) from exc

    return {
        "id_produccion": pid,
        "mensaje": "Producción registrada.",
        "turno": turno,
        "fecha": fecha.isoformat(),
        "origen": origen[0],
        "preparado": prep_nombre,
    }


@router.post("/mermas")
def registrar_merma(body: MermaIn, user: dict = Depends(require_cocina)):
    """HU-012 - descarte con motivo y quién asume el costo."""
    if not body.motivo or not body.asume_costo:
        raise HTTPException(400, "Falta el motivo o quién asume el costo.")

    turno = (body.turno or _turno_ahora()).strip() or _turno_ahora()
    actor = _actor(user)
    fecha = _now_bogota().date()

    try:
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    select nombre, unidad, coalesce(costo_unitario, 0)::float
                    from insumo where id_insumo = %s
                    """,
                    (body.id_insumo,),
                )
                row = cur.fetchone()
                if not row:
                    raise HTTPException(404, "No se encontró el insumo.")
                costo = round(float(row[2]) * float(body.cantidad), 2)

                descontar_insumo_peps(
                    cur,
                    body.id_insumo,
                    body.cantidad,
                    tipo="salida_merma",
                    actor_sub=actor,
                    turno=turno,
                    nota=f"motivo={body.motivo}; asume={body.asume_costo}"
                    + (f"; {body.nota}" if body.nota else ""),
                )
                cur.execute(
                    """
                    insert into merma
                      (fecha, turno, id_insumo, cantidad, motivo, asume_costo,
                       costo_estimado, actor_sub, nota)
                    values (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                    returning id_merma
                    """,
                    (
                        fecha,
                        turno,
                        body.id_insumo,
                        body.cantidad,
                        body.motivo,
                        body.asume_costo,
                        costo,
                        actor,
                        body.nota,
                    ),
                )
                mid = cur.fetchone()[0]
                conn.commit()
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            500,
            "No se pudo registrar la merma. Intente de nuevo.",
        ) from exc

    return {
        "id_merma": mid,
        "mensaje": "Merma registrada.",
        "costo_estimado": costo,
        "turno": turno,
        "fecha": fecha.isoformat(),
        "insumo": row[0],
    }


@router.get("/mermas")
def listar_mermas(
    periodo: Literal["dia", "semana", "mes"] = "dia",
    _user: dict = Depends(require_cocina),
):
    """Merma del periodo en cantidad y pesos (aparte de ventas)."""
    today = _now_bogota().date()
    if periodo == "dia":
        start_d = today
    elif periodo == "semana":
        start_d = today - timedelta(days=6)
    else:
        start_d = today.replace(day=1)

    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                select m.id_merma, m.fecha, m.turno, m.cantidad, m.motivo,
                       m.asume_costo, m.costo_estimado::float, m.creado_en,
                       i.nombre, i.unidad
                from merma m
                join insumo i on i.id_insumo = m.id_insumo
                where m.fecha >= %s and m.fecha <= %s
                order by m.creado_en desc
                """,
                (start_d, today),
            )
            rows = cur.fetchall()

    items = [
        {
            "id": r[0],
            "fecha": r[1].isoformat() if r[1] else None,
            "turno": r[2],
            "cantidad": float(r[3]),
            "motivo": r[4],
            "asume_costo": r[5],
            "costo_estimado": float(r[6] or 0),
            "creado_en": r[7].isoformat() if r[7] else None,
            "insumo": r[8],
            "unidad": r[9],
        }
        for r in rows
    ]
    return {
        "periodo": periodo,
        "items": items,
        "total_cantidad": round(sum(i["cantidad"] for i in items), 3),
        "total_pesos": round(sum(i["costo_estimado"] for i in items), 2),
    }
