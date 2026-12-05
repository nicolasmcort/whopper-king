"""
PQRS - RNF-30: radicado, plazo 15 días hábiles, listado y atención admin.
"""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from ..auth import require_admin, user_email
from ..business_days import add_business_days, today_bogota
from ..db import get_conn
from ..deps import require_cliente
from ..schemas import PqrsCreate, PqrsOut

router = APIRouter(prefix="/pqrs", tags=["pqrs"])

SLA_DIAS_HABILES = 15


class PqrsResponderIn(BaseModel):
    respuesta: str = Field(min_length=3, max_length=4000)
    estado: str = "cerrada"


def _row_out(r) -> PqrsOut:
    return PqrsOut(
        id_pqrs=r[0],
        tipo=r[1],
        descripcion=r[2],
        evidencia=r[3],
        num_radicado=r[4],
        id_cliente=r[5],
        creado_en=r[6],
        estado=r[7] if len(r) > 7 else "abierta",
        fecha_limite=r[8] if len(r) > 8 else None,
        respuesta=r[9] if len(r) > 9 else None,
        atendido_en=r[10] if len(r) > 10 else None,
        vencida=bool(r[11]) if len(r) > 11 else False,
    )


# Prefijo pqrs.: evita AmbiguousColumn al hacer JOIN con cliente (ambos tienen id_cliente).
_SELECT = """
    select pqrs.id_pqrs, pqrs.tipo, pqrs.descripcion, pqrs.evidencia, pqrs.num_radicado,
           pqrs.id_cliente, pqrs.creado_en,
           coalesce(pqrs.estado, 'abierta'), pqrs.fecha_limite, pqrs.respuesta, pqrs.atendido_en,
           case
             when coalesce(pqrs.estado, 'abierta') = 'abierta'
              and pqrs.fecha_limite is not null
              and pqrs.fecha_limite < current_date
             then true else false
           end as vencida
"""


@router.post("", response_model=PqrsOut, status_code=201)
def crear_pqrs(body: PqrsCreate, cliente: dict = Depends(require_cliente)):
    radicado = f"PQRS-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}-{cliente['id_cliente']}"
    limite = add_business_days(today_bogota(), SLA_DIAS_HABILES)
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                insert into pqrs (
                  tipo, descripcion, evidencia, num_radicado, id_cliente,
                  estado, fecha_limite
                )
                values (%s, %s, %s, %s, %s, 'abierta', %s)
                returning id_pqrs, tipo, descripcion, evidencia, num_radicado,
                          id_cliente, creado_en, estado, fecha_limite, respuesta,
                          atendido_en
                """,
                (
                    body.tipo,
                    body.descripcion,
                    body.evidencia,
                    radicado,
                    cliente["id_cliente"],
                    limite,
                ),
            )
            r = cur.fetchone()
            conn.commit()
    # append vencida=false
    return _row_out((*r, False))


@router.get("", response_model=list[PqrsOut])
def listar_mias(cliente: dict = Depends(require_cliente)):
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                f"""
                {_SELECT}
                from pqrs where id_cliente = %s
                order by creado_en desc nulls last, id_pqrs desc
                """,
                (cliente["id_cliente"],),
            )
            rows = cur.fetchall()
    return [_row_out(r) for r in rows]


@router.get("/admin")
def listar_admin(
    solo_abiertas: bool = Query(True),
    solo_venccidas: bool = Query(False),
    _user: dict = Depends(require_admin),
):
    """Panel de atención - alertas por vencimiento (RNF-30)."""
    clauses = ["1=1"]
    if solo_abiertas:
        clauses.append("coalesce(pqrs.estado, 'abierta') = 'abierta'")
    if solo_venccidas:
        clauses.append(
            "coalesce(pqrs.estado, 'abierta') = 'abierta' "
            "and pqrs.fecha_limite is not null "
            "and pqrs.fecha_limite < current_date"
        )
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                f"""
                {_SELECT},
                       c.nombre, c.correo, c.telefono
                from pqrs
                join cliente c on c.id_cliente = pqrs.id_cliente
                where {" and ".join(clauses)}
                order by
                  case when coalesce(pqrs.estado,'abierta')='abierta'
                        and pqrs.fecha_limite is not null
                        and pqrs.fecha_limite < current_date then 0
                       when coalesce(pqrs.estado,'abierta')='abierta' then 1
                       else 2 end,
                  pqrs.fecha_limite nulls last,
                  pqrs.creado_en desc
                """
            )
            rows = cur.fetchall()
            cur.execute(
                """
                select
                  count(*) filter (where coalesce(estado,'abierta')='abierta') as abiertas,
                  count(*) filter (
                    where coalesce(estado,'abierta')='abierta'
                      and fecha_limite is not null
                      and fecha_limite < current_date
                  ) as vencidas,
                  count(*) filter (
                    where coalesce(estado,'abierta')='abierta'
                      and fecha_limite is not null
                      and fecha_limite >= current_date
                      and fecha_limite <= current_date + 3
                  ) as por_vencer
                from pqrs
                """
            )
            s = cur.fetchone()
    items = []
    for r in rows:
        base = _row_out(r[:12])
        items.append(
            {
                **base.model_dump(mode="json"),
                "cliente_nombre": r[12],
                "cliente_correo": r[13],
                "cliente_telefono": r[14],
                "dias_restantes": (
                    (r[8] - today_bogota()).days if r[8] else None
                ),
            }
        )
    return {
        "resumen": {
            "abiertas": int(s[0] or 0),
            "vencidas": int(s[1] or 0),
            "por_vencer_3d": int(s[2] or 0),
            "sla_dias_habiles": SLA_DIAS_HABILES,
        },
        "items": items,
    }


@router.post("/admin/{id_pqrs}/responder")
def responder_pqrs(
    id_pqrs: int,
    body: PqrsResponderIn,
    user: dict = Depends(require_admin),
):
    actor = str(user.get("sub") or user_email(user) or "")[:128] or None
    estado = (body.estado or "cerrada").strip() or "cerrada"
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                update pqrs set
                  respuesta = %s,
                  estado = %s,
                  atendido_por = %s,
                  atendido_en = now()
                where id_pqrs = %s
                returning id_pqrs, num_radicado, estado, fecha_limite
                """,
                (body.respuesta.strip(), estado, actor, id_pqrs),
            )
            row = cur.fetchone()
            if not row:
                raise HTTPException(404, "PQRS no encontrada")
            conn.commit()
    return {
        "id_pqrs": row[0],
        "num_radicado": row[1],
        "estado": row[2],
        "fecha_limite": row[3].isoformat() if row[3] else None,
        "mensaje": "Respuesta registrada.",
    }
