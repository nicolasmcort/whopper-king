from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from ..auth import require_user, verify_cognito_token
from ..config import get_settings
from ..db import get_conn
from ..deps import fetch_direcciones, get_or_404_cliente_by_id, require_cliente
from ..schemas import (
    ClienteConsentIn,
    ClienteCreate,
    ClienteLookupOut,
    ClienteOut,
    ClienteUpdate,
    DireccionOut,
)

router = APIRouter(prefix="/clientes", tags=["clientes"])
_optional_bearer = HTTPBearer(auto_error=False)

HU001_FALTA = "Falta el nombre o el teléfono."
HU001_NO_GUARDO = "No se pudo guardar el registro. Intente de nuevo."

# RNF-28 - Finalidad informada al titular (Ley 1581 / Decreto 1377)
FINALIDAD_TRATAMIENTO = (
    "Identificación y gestión de pedidos; notificaciones operativas del estado "
    "del pedido; atención de PQRS. No se comercializa ni cede a terceros con fines comerciales."
)


def _out(row: dict, direcciones: list[dict] | None = None) -> ClienteOut:
    return ClienteOut(
        id_cliente=row["id_cliente"],
        cognito_sub=row.get("cognito_sub"),
        correo=row["correo"],
        nombre=row["nombre"],
        telefono=row.get("telefono"),
        direcciones=[DireccionOut(**d) for d in (direcciones or [])],
        consentimiento_tratamiento=bool(row.get("consentimiento_tratamiento")),
        consentimiento_fecha=row.get("consentimiento_fecha"),
        consentimiento_finalidad=row.get("consentimiento_finalidad"),
    )


def _normalize_phone(raw: str | None) -> str:
    return (raw or "").replace(" ", "").strip()


def _phone_digits(raw: str | None) -> str:
    return "".join(ch for ch in (raw or "") if ch.isdigit())


@router.post("", response_model=ClienteOut, status_code=201)
def crear_cliente(body: ClienteCreate, user: dict = Depends(require_user)):
    """HU-001 - Registro. Vincula perfil BD al JWT Cognito (sin contraseña en BD)."""
    sub = user["sub"]
    correo = body.correo or user.get("email")
    nombre = (body.nombre or "").strip()
    telefono = _normalize_phone(body.telefono) or None

    if not nombre:
        raise HTTPException(status_code=400, detail=HU001_FALTA)
    if not correo:
        raise HTTPException(status_code=400, detail="correo requerido (body o token)")
    if not body.consentimiento_tratamiento:
        raise HTTPException(
            status_code=400,
            detail="Debes autorizar el tratamiento de datos personales (Ley 1581).",
        )

    consent_at = datetime.now(timezone.utc)
    try:
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute("select id_cliente from cliente where cognito_sub = %s", (sub,))
                if cur.fetchone():
                    raise HTTPException(status_code=409, detail="Cliente ya registrado")

                cur.execute(
                    """
                    insert into cliente (
                      cognito_sub, correo, nombre, telefono,
                      consentimiento_tratamiento, consentimiento_fecha,
                      consentimiento_finalidad
                    )
                    values (%s, %s, %s, %s, true, %s, %s)
                    returning id_cliente, cognito_sub, correo, nombre, telefono,
                              consentimiento_tratamiento, consentimiento_fecha,
                              consentimiento_finalidad
                    """,
                    (sub, str(correo), nombre, telefono, consent_at, FINALIDAD_TRATAMIENTO),
                )
                row = cur.fetchone()
                id_cliente = row[0]
                if body.direccion:
                    d = body.direccion
                    cur.execute(
                        """
                        insert into direccion (
                          nombre, direccion, barrio, apartamento,
                          indicacion_adicional, predeterminado, id_cliente
                        ) values (%s,%s,%s,%s,%s,true,%s)
                        """,
                        (
                            d.nombre,
                            d.direccion,
                            d.barrio,
                            d.apartamento,
                            d.indicacion_adicional,
                            id_cliente,
                        ),
                    )
                conn.commit()
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=HU001_NO_GUARDO) from exc

    cliente = {
        "id_cliente": row[0],
        "cognito_sub": row[1],
        "correo": row[2],
        "nombre": row[3],
        "telefono": row[4],
        "consentimiento_tratamiento": bool(row[5]),
        "consentimiento_fecha": row[6],
        "consentimiento_finalidad": row[7],
    }
    return _out(cliente, fetch_direcciones(id_cliente))


@router.get("/lookup", response_model=ClienteLookupOut)
def lookup_por_telefono(telefono: str = Query(..., min_length=7)):
    """HU-001 - Si el teléfono ya está registrado, devolver nombre y direcciones previas."""
    wanted = _phone_digits(telefono)
    if len(wanted) < 7:
        raise HTTPException(status_code=400, detail=HU001_FALTA)

    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                select id_cliente, nombre, telefono
                from cliente
                where regexp_replace(coalesce(telefono, ''), '[^0-9]', '', 'g') = %s
                   or telefono = %s
                limit 1
                """,
                (wanted, _normalize_phone(telefono)),
            )
            row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Cliente no encontrado")

    dirs = fetch_direcciones(row[0])
    return ClienteLookupOut(
        nombre=row[1],
        telefono=row[2],
        direcciones=[DireccionOut(**d) for d in dirs],
    )


@router.get("", response_model=ClienteOut)
def buscar_cliente(
    telefono: str | None = Query(default=None),
    creds: HTTPAuthorizationCredentials | None = Depends(_optional_bearer),
):
    """Perfil JWT; el lookup público por teléfono está en GET /clientes/lookup."""
    if telefono:
        # Compat: redirige al lookup seguro (sin correo/cognito) vía 400 hint
        raise HTTPException(
            status_code=400,
            detail="Usa GET /api/v1/clientes/lookup?telefono=…",
        )

    if creds is None or creds.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=401,
            detail="Authorization Bearer requerido",
        )
    user = verify_cognito_token(creds.credentials, get_settings())
    cliente = require_cliente(user)
    return _out(cliente, fetch_direcciones(cliente["id_cliente"]))


@router.get("/me", response_model=ClienteOut)
def mi_perfil(cliente: dict = Depends(require_cliente)):
    return _out(cliente, fetch_direcciones(cliente["id_cliente"]))


@router.post("/me/consentimiento", response_model=ClienteOut)
def registrar_consentimiento(
    body: ClienteConsentIn,
    cliente: dict = Depends(require_cliente),
):
    """RNF-28 - Persistir autorización con fecha y finalidad informada."""
    if not body.consentimiento_tratamiento:
        raise HTTPException(
            status_code=400,
            detail="La autorización debe ser afirmativa para registrar el consentimiento.",
        )
    consent_at = datetime.now(timezone.utc)
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                update cliente set
                  consentimiento_tratamiento = true,
                  consentimiento_fecha = %s,
                  consentimiento_finalidad = %s
                where id_cliente = %s
                returning id_cliente, cognito_sub, correo, nombre, telefono,
                          consentimiento_tratamiento, consentimiento_fecha,
                          consentimiento_finalidad
                """,
                (consent_at, FINALIDAD_TRATAMIENTO, cliente["id_cliente"]),
            )
            row = cur.fetchone()
            conn.commit()
    updated = {
        "id_cliente": row[0],
        "cognito_sub": row[1],
        "correo": row[2],
        "nombre": row[3],
        "telefono": row[4],
        "consentimiento_tratamiento": bool(row[5]),
        "consentimiento_fecha": row[6],
        "consentimiento_finalidad": row[7],
    }
    return _out(updated, fetch_direcciones(cliente["id_cliente"]))


@router.get("/me/exportacion")
def exportar_datos_titular(cliente: dict = Depends(require_cliente)):
    """RNF-28 - Derecho de consulta: paquete JSON con los datos del titular."""
    id_cliente = cliente["id_cliente"]
    dirs = fetch_direcciones(id_cliente)
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                select id_pedido, numero_pedido, total::float, fecha, lugar,
                       numero_mesa, estado, metodo_pago
                from pedido
                where id_cliente = %s
                order by fecha desc nulls last, id_pedido desc
                limit 200
                """,
                (id_cliente,),
            )
            pedidos = cur.fetchall()
            cur.execute(
                """
                select id_pqrs, tipo, descripcion, num_radicado, creado_en
                from pqrs
                where id_cliente = %s
                order by creado_en desc nulls last, id_pqrs desc
                limit 100
                """,
                (id_cliente,),
            )
            pqrs_rows = cur.fetchall()

    def _iso(v):
        if v is None:
            return None
        if isinstance(v, datetime):
            return v.isoformat()
        return str(v)

    return {
        "marco_legal": "Ley 1581 de 2012 y Decreto 1377 de 2013",
        "responsable": "Whopper King Las Cuadras",
        "exportado_en": datetime.now(timezone.utc).isoformat(),
        "titular": {
            "id_cliente": id_cliente,
            "nombre": cliente["nombre"],
            "correo": cliente["correo"],
            "telefono": cliente.get("telefono"),
        },
        "autorizacion": {
            "consentimiento_tratamiento": bool(
                cliente.get("consentimiento_tratamiento")
            ),
            "consentimiento_fecha": _iso(cliente.get("consentimiento_fecha")),
            "consentimiento_finalidad": cliente.get("consentimiento_finalidad")
            or FINALIDAD_TRATAMIENTO,
        },
        "direcciones": [
            {
                "id_direccion": d["id_direccion"],
                "nombre": d["nombre"],
                "direccion": d["direccion"],
                "barrio": d.get("barrio"),
                "apartamento": d.get("apartamento"),
                "indicacion_adicional": d.get("indicacion_adicional"),
                "predeterminado": d.get("predeterminado"),
            }
            for d in dirs
        ],
        "pedidos": [
            {
                "id_pedido": p[0],
                "numero_pedido": p[1],
                "total": float(p[2]),
                "fecha": _iso(p[3]),
                "lugar": p[4],
                "numero_mesa": p[5],
                "estado": p[6],
                "metodo_pago": p[7],
            }
            for p in pedidos
        ],
        "pqrs": [
            {
                "id_pqrs": r[0],
                "tipo": r[1],
                "descripcion": r[2],
                "num_radicado": r[3],
                "creado_en": _iso(r[4]),
            }
            for r in pqrs_rows
        ],
    }


@router.patch("/{id_cliente}", response_model=ClienteOut)
def actualizar_cliente(
    id_cliente: int,
    body: ClienteUpdate,
    cliente: dict = Depends(require_cliente),
):
    """HU-001 - Corregir datos del cliente."""
    if cliente["id_cliente"] != id_cliente:
        raise HTTPException(status_code=403, detail="No puedes editar otro cliente")
    fields = []
    values: list = []
    if body.nombre is not None:
        nombre = body.nombre.strip()
        if not nombre:
            raise HTTPException(status_code=400, detail=HU001_FALTA)
        fields.append("nombre = %s")
        values.append(nombre)
    if body.telefono is not None:
        telefono = _normalize_phone(body.telefono)
        if len(_phone_digits(telefono)) < 7:
            raise HTTPException(status_code=400, detail=HU001_FALTA)
        fields.append("telefono = %s")
        values.append(telefono)
    if body.correo is not None:
        fields.append("correo = %s")
        values.append(str(body.correo))
    if not fields:
        return _out(cliente, fetch_direcciones(id_cliente))
    values.append(id_cliente)
    try:
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    f"update cliente set {', '.join(fields)} where id_cliente = %s "
                    "returning id_cliente, cognito_sub, correo, nombre, telefono, "
                    "coalesce(consentimiento_tratamiento, false), consentimiento_fecha, "
                    "consentimiento_finalidad",
                    values,
                )
                row = cur.fetchone()
                conn.commit()
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=HU001_NO_GUARDO) from exc
    updated = {
        "id_cliente": row[0],
        "cognito_sub": row[1],
        "correo": row[2],
        "nombre": row[3],
        "telefono": row[4],
        "consentimiento_tratamiento": bool(row[5]),
        "consentimiento_fecha": row[6],
        "consentimiento_finalidad": row[7],
    }
    return _out(updated, fetch_direcciones(id_cliente))


@router.delete("/{id_cliente}", status_code=204)
def borrar_cliente(id_cliente: int, cliente: dict = Depends(require_cliente)):
    """HU-01 - Supresión (Ley 1581)."""
    if cliente["id_cliente"] != id_cliente:
        raise HTTPException(status_code=403, detail="No puedes borrar otro cliente")
    get_or_404_cliente_by_id(id_cliente)
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("delete from cliente where id_cliente = %s", (id_cliente,))
            conn.commit()
    return None
