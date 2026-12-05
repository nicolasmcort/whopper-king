from fastapi import APIRouter, Depends, HTTPException

from ..db import get_conn
from ..deps import fetch_direcciones, require_cliente
from ..schemas import DireccionIn, DireccionOut

router = APIRouter(prefix="/direcciones", tags=["direcciones"])


@router.get("", response_model=list[DireccionOut])
def listar(cliente: dict = Depends(require_cliente)):
    return [DireccionOut(**d) for d in fetch_direcciones(cliente["id_cliente"])]


@router.post("", response_model=DireccionOut, status_code=201)
def crear(body: DireccionIn, cliente: dict = Depends(require_cliente)):
    with get_conn() as conn:
        with conn.cursor() as cur:
            if body.predeterminado:
                cur.execute(
                    "update direccion set predeterminado = false where id_cliente = %s",
                    (cliente["id_cliente"],),
                )
            cur.execute(
                """
                insert into direccion (
                  nombre, direccion, barrio, apartamento,
                  indicacion_adicional, predeterminado, id_cliente
                ) values (%s,%s,%s,%s,%s,%s,%s)
                returning id_direccion, nombre, direccion, barrio, apartamento,
                          indicacion_adicional, predeterminado, id_cliente
                """,
                (
                    body.nombre,
                    body.direccion,
                    body.barrio,
                    body.apartamento,
                    body.indicacion_adicional,
                    body.predeterminado,
                    cliente["id_cliente"],
                ),
            )
            r = cur.fetchone()
            conn.commit()
    return DireccionOut(
        id_direccion=r[0],
        nombre=r[1],
        direccion=r[2],
        barrio=r[3],
        apartamento=r[4],
        indicacion_adicional=r[5],
        predeterminado=r[6],
        id_cliente=r[7],
    )


@router.patch("/{id_direccion}", response_model=DireccionOut)
def actualizar(
    id_direccion: int,
    body: DireccionIn,
    cliente: dict = Depends(require_cliente),
):
    """HU-001 - Corregir una dirección guardada."""
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "select id_cliente from direccion where id_direccion = %s",
                (id_direccion,),
            )
            row = cur.fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Dirección no encontrada")
            if row[0] != cliente["id_cliente"]:
                raise HTTPException(status_code=403, detail="No autorizado")
            if body.predeterminado:
                cur.execute(
                    "update direccion set predeterminado = false where id_cliente = %s",
                    (cliente["id_cliente"],),
                )
            cur.execute(
                """
                update direccion set
                  nombre = %s,
                  direccion = %s,
                  barrio = %s,
                  apartamento = %s,
                  indicacion_adicional = %s,
                  predeterminado = %s
                where id_direccion = %s
                returning id_direccion, nombre, direccion, barrio, apartamento,
                          indicacion_adicional, predeterminado, id_cliente
                """,
                (
                    body.nombre,
                    body.direccion,
                    body.barrio,
                    body.apartamento,
                    body.indicacion_adicional,
                    body.predeterminado,
                    id_direccion,
                ),
            )
            r = cur.fetchone()
            conn.commit()
    return DireccionOut(
        id_direccion=r[0],
        nombre=r[1],
        direccion=r[2],
        barrio=r[3],
        apartamento=r[4],
        indicacion_adicional=r[5],
        predeterminado=r[6],
        id_cliente=r[7],
    )


@router.delete("/{id_direccion}", status_code=204)
def borrar(id_direccion: int, cliente: dict = Depends(require_cliente)):
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "select id_cliente from direccion where id_direccion = %s",
                (id_direccion,),
            )
            row = cur.fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Dirección no encontrada")
            if row[0] != cliente["id_cliente"]:
                raise HTTPException(status_code=403, detail="No autorizado")
            cur.execute(
                "delete from direccion where id_direccion = %s", (id_direccion,)
            )
            conn.commit()
    return None
