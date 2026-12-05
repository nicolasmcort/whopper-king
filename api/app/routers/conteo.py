"""
HU-015 - Cuadrar el conteo de la semana (físico vs sistema).
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..auth import require_admin, user_email
from ..db import get_conn
from ..stock_peps import descontar_insumo_peps

router = APIRouter(prefix="/conteo", tags=["conteo"])

# Prioridad del PDF: carnes y gaseosas primero
PRIORIDAD_KEYWORDS = (
    "carne",
    "res",
    "pollo",
    "pechuga",
    "gaseosa",
    "coca",
    "bebida",
    "refresco",
)


def _actor(user: dict[str, Any]) -> str | None:
    return str(user.get("sub") or user_email(user) or "")[:128] or None


def _semana_inicio(d: datetime | None = None) -> Any:
    now = d or datetime.now(timezone.utc)
    local = now - timedelta(hours=5)
    # Lunes de la semana calendario Colombia
    day = local.date()
    return day - timedelta(days=day.weekday())


def _es_prioridad(nombre: str) -> bool:
    n = (nombre or "").lower()
    return any(k in n for k in PRIORIDAD_KEYWORDS)


def _linea_dict(r: tuple) -> dict[str, Any]:
    return {
        "id_linea": r[0],
        "id_insumo": r[1],
        "insumo": r[2],
        "unidad": r[3],
        "stock_sistema": float(r[4]),
        "conteo_fisico": float(r[5]) if r[5] is not None else None,
        "diferencia": float(r[6]) if r[6] is not None else None,
        "pct_diferencia": float(r[7]) if r[7] is not None else None,
        "causa": r[8],
        "es_fuga": bool(r[9]),
        "prioridad": bool(r[10]),
        "cuadra": r[5] is not None and abs(float(r[6] or 0)) < 0.001,
    }


def _fetch_conteo(cur, id_conteo: int) -> dict[str, Any]:
    cur.execute(
        """
        select id_conteo, semana_inicio, abierto_en, cerrado_en,
               duracion_minutos, pct_diferencia, actor_sub, nota
        from conteo_semana where id_conteo = %s
        """,
        (id_conteo,),
    )
    h = cur.fetchone()
    if not h:
        raise HTTPException(404, "No se encontró el conteo.")
    cur.execute(
        """
        select l.id_linea, l.id_insumo, i.nombre, i.unidad,
               l.stock_sistema::float, l.conteo_fisico::float,
               l.diferencia::float, l.pct_diferencia::float,
               l.causa, l.es_fuga, l.prioridad
        from conteo_semana_linea l
        join insumo i on i.id_insumo = l.id_insumo
        where l.id_conteo = %s
        order by l.prioridad desc, i.nombre
        """,
        (id_conteo,),
    )
    lineas = [_linea_dict(r) for r in cur.fetchall()]
    return {
        "id_conteo": h[0],
        "semana_inicio": h[1].isoformat() if h[1] else None,
        "abierto_en": h[2].isoformat() if h[2] else None,
        "cerrado_en": h[3].isoformat() if h[3] else None,
        "duracion_minutos": float(h[4]) if h[4] is not None else None,
        "pct_diferencia": float(h[5]) if h[5] is not None else None,
        "actor_sub": h[6],
        "nota": h[7],
        "abierto": h[3] is None,
        "lineas": lineas,
    }


class LineaConteoIn(BaseModel):
    id_insumo: int
    conteo_fisico: float | None = None
    causa: str | None = None
    es_fuga: bool = False


class GuardarConteoIn(BaseModel):
    lineas: list[LineaConteoIn] = Field(min_length=1)
    nota: str | None = None


class CerrarConteoIn(BaseModel):
    lineas: list[LineaConteoIn] = Field(default_factory=list)
    aplicar_stock: bool = False
    nota: str | None = None


@router.get("/activo")
def conteo_activo(_user: dict = Depends(require_admin)):
    """Último conteo abierto, o null."""
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                select id_conteo from conteo_semana
                where cerrado_en is null
                order by abierto_en desc
                limit 1
                """
            )
            row = cur.fetchone()
            if not row:
                return {"conteo": None}
            return {"conteo": _fetch_conteo(cur, row[0])}


@router.get("/{id_conteo}")
def get_conteo(id_conteo: int, _user: dict = Depends(require_admin)):
    with get_conn() as conn:
        with conn.cursor() as cur:
            return _fetch_conteo(cur, id_conteo)


@router.post("/abrir")
def abrir_conteo(user: dict = Depends(require_admin)):
    """Inicia cronómetro y congela stock_sistema (ya con ventas/correcciones)."""
    actor = _actor(user)
    semana = _semana_inicio()
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "select id_conteo from conteo_semana where cerrado_en is null limit 1"
            )
            existing = cur.fetchone()
            if existing:
                return {
                    "mensaje": "Ya hay un conteo abierto.",
                    "conteo": _fetch_conteo(cur, existing[0]),
                }

            cur.execute(
                """
                insert into conteo_semana (semana_inicio, actor_sub)
                values (%s, %s)
                returning id_conteo
                """,
                (semana, actor),
            )
            id_conteo = cur.fetchone()[0]
            cur.execute(
                """
                select id_insumo, nombre, cantidad_actual::float, unidad
                from insumo
                order by nombre
                """
            )
            for id_insumo, nombre, stock, _und in cur.fetchall():
                cur.execute(
                    """
                    insert into conteo_semana_linea (
                      id_conteo, id_insumo, stock_sistema, prioridad
                    ) values (%s, %s, %s, %s)
                    """,
                    (id_conteo, id_insumo, stock, _es_prioridad(nombre)),
                )
            conn.commit()
            payload = _fetch_conteo(cur, id_conteo)
    return {
        "mensaje": "Conteo abierto. Empieza por carnes y gaseosas (marcadas).",
        "conteo": payload,
    }


def _aplicar_lineas(cur, id_conteo: int, lineas: list[LineaConteoIn]) -> None:
    for ln in lineas:
        if ln.conteo_fisico is None:
            continue
        fisico = float(ln.conteo_fisico)
        cur.execute(
            """
            select stock_sistema::float from conteo_semana_linea
            where id_conteo = %s and id_insumo = %s
            """,
            (id_conteo, ln.id_insumo),
        )
        row = cur.fetchone()
        if not row:
            continue
        sistema = float(row[0])
        diff = round(fisico - sistema, 3)
        pct = (
            round((diff / sistema) * 100.0, 3)
            if abs(sistema) > 0.0001
            else (0.0 if abs(diff) < 0.0001 else 100.0)
        )
        causa = (ln.causa or "").strip() or None
        es_fuga = bool(ln.es_fuga) or (abs(diff) >= 0.001 and not causa)
        if abs(diff) < 0.001:
            es_fuga = False
            causa = causa or None
        cur.execute(
            """
            update conteo_semana_linea
            set conteo_fisico = %s,
                diferencia = %s,
                pct_diferencia = %s,
                causa = %s,
                es_fuga = %s
            where id_conteo = %s and id_insumo = %s
            """,
            (fisico, diff, pct, causa, es_fuga, id_conteo, ln.id_insumo),
        )


@router.post("/{id_conteo}/guardar")
def guardar_conteo(
    id_conteo: int,
    body: GuardarConteoIn,
    user: dict = Depends(require_admin),
):
    actor = _actor(user)
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "select cerrado_en from conteo_semana where id_conteo = %s",
                (id_conteo,),
            )
            row = cur.fetchone()
            if not row:
                raise HTTPException(404, "No se encontró el conteo.")
            if row[0] is not None:
                raise HTTPException(400, "El conteo ya está cerrado.")
            for ln in body.lineas:
                if ln.conteo_fisico is None:
                    raise HTTPException(400, "Falta el conteo físico.")
            _aplicar_lineas(cur, id_conteo, body.lineas)
            if body.nota is not None:
                cur.execute(
                    "update conteo_semana set nota = %s, actor_sub = coalesce(%s, actor_sub) where id_conteo = %s",
                    (body.nota, actor, id_conteo),
                )
            conn.commit()
            return {
                "mensaje": "Conteo guardado.",
                "conteo": _fetch_conteo(cur, id_conteo),
            }


@router.post("/{id_conteo}/cerrar")
def cerrar_conteo(
    id_conteo: int,
    body: CerrarConteoIn,
    user: dict = Depends(require_admin),
):
    """Cierra, exige físico en todas las líneas, calcula % global y minutos."""
    actor = _actor(user)
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                select abierto_en, cerrado_en from conteo_semana where id_conteo = %s
                """,
                (id_conteo,),
            )
            row = cur.fetchone()
            if not row:
                raise HTTPException(404, "No se encontró el conteo.")
            if row[1] is not None:
                raise HTTPException(400, "El conteo ya está cerrado.")
            abierto_en = row[0]

            if body.lineas:
                for ln in body.lineas:
                    if ln.conteo_fisico is None:
                        raise HTTPException(400, "Falta el conteo físico.")
                _aplicar_lineas(cur, id_conteo, body.lineas)

            # MVP: prioridad (carnes/gaseosas) debe tener físico;
            # el resto sin digitar se asume igual al sistema.
            cur.execute(
                """
                update conteo_semana_linea
                set conteo_fisico = stock_sistema,
                    diferencia = 0,
                    pct_diferencia = 0,
                    es_fuga = false
                where id_conteo = %s
                  and conteo_fisico is null
                  and prioridad = false
                """,
                (id_conteo,),
            )
            cur.execute(
                """
                select count(*) from conteo_semana_linea
                where id_conteo = %s and prioridad = true and conteo_fisico is null
                """,
                (id_conteo,),
            )
            if int(cur.fetchone()[0] or 0) > 0:
                raise HTTPException(400, "Falta el conteo físico.")

            cur.execute(
                """
                select id_insumo, stock_sistema::float, conteo_fisico::float,
                       diferencia::float, es_fuga, causa
                from conteo_semana_linea
                where id_conteo = %s
                """,
                (id_conteo,),
            )
            todas = cur.fetchall()
            if any(r[2] is None for r in todas):
                raise HTTPException(400, "Falta el conteo físico.")

            # % diferencia global = promedio |pct| de líneas (o suma abs/sistema)
            sum_sis = sum(abs(float(r[1])) for r in todas) or 0.0
            sum_abs_diff = sum(abs(float(r[3] or 0)) for r in todas)
            pct_global = (
                round((sum_abs_diff / sum_sis) * 100.0, 3) if sum_sis > 0 else 0.0
            )

            cerrado = datetime.now(timezone.utc)
            mins = round((cerrado - abierto_en).total_seconds() / 60.0, 2)

            if body.aplicar_stock:
                for id_insumo, sistema, fisico, diff, _fuga, _causa in todas:
                    delta = float(fisico) - float(sistema)
                    if abs(delta) < 0.001:
                        continue
                    if delta < 0:
                        descontar_insumo_peps(
                            cur,
                            int(id_insumo),
                            -delta,
                            tipo="ajuste_conteo",
                            actor_sub=actor,
                            nota=f"conteo #{id_conteo} ajuste PEPS",
                        )
                    else:
                        cur.execute(
                            """
                            update insumo
                            set cantidad_actual = cantidad_actual + %s
                            where id_insumo = %s
                            """,
                            (delta, id_insumo),
                        )
                        cur.execute(
                            """
                            insert into movimiento_stock
                              (id_insumo, tipo, cantidad, actor_sub, nota)
                            values (%s, 'ajuste_conteo', %s, %s, %s)
                            """,
                            (
                                id_insumo,
                                delta,
                                actor,
                                f"conteo #{id_conteo} sube al físico",
                            ),
                        )

            cur.execute(
                """
                update conteo_semana
                set cerrado_en = %s,
                    duracion_minutos = %s,
                    pct_diferencia = %s,
                    actor_sub = coalesce(%s, actor_sub),
                    nota = coalesce(%s, nota)
                where id_conteo = %s
                """,
                (cerrado, mins, pct_global, actor, body.nota, id_conteo),
            )
            conn.commit()
            payload = _fetch_conteo(cur, id_conteo)

    return {
        "mensaje": f"Conteo cerrado en {mins:.1f} min. Diferencia {pct_global:.2f} %.",
        "conteo": payload,
    }


@router.get("")
def listar_conteos(
    limite: int = 10,
    _user: dict = Depends(require_admin),
):
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                select id_conteo, semana_inicio, abierto_en, cerrado_en,
                       duracion_minutos, pct_diferencia
                from conteo_semana
                order by abierto_en desc
                limit %s
                """,
                (limite,),
            )
            rows = cur.fetchall()
    return {
        "items": [
            {
                "id_conteo": r[0],
                "semana_inicio": r[1].isoformat() if r[1] else None,
                "abierto_en": r[2].isoformat() if r[2] else None,
                "cerrado_en": r[3].isoformat() if r[3] else None,
                "duracion_minutos": float(r[4]) if r[4] is not None else None,
                "pct_diferencia": float(r[5]) if r[5] is not None else None,
                "abierto": r[3] is None,
            }
            for r in rows
        ]
    }
