import secrets
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException

from ..db import get_conn
from ..deps import require_cliente
from ..schemas import (
    PedidoCreate,
    PedidoInvitadoCreate,
    PedidoOut,
    PedidoPagoIn,
    PedidoLineaOut,
)


def _canal_code(canal: str) -> str:
    c = (canal or "").strip().lower()
    if c == "domicilio":
        return "DOM"
    if c in ("para_llevar", "para-llevar", "llevar"):
        return "LLE"
    return "LOC"


def _nuevo_numero_pedido(canal: str) -> str:
    """
    Código largo y único por pedido (local o domicilio).
    Ej: WK-DOM-20261204-160955-A3F9C2B1E4  (≤ 50 chars)
    """
    now = datetime.now(timezone.utc)
    stamp = now.strftime("%Y%m%d-%H%M%S")
    token = secrets.token_hex(5).upper()
    return f"WK-{_canal_code(canal)}-{stamp}-{token}"

router = APIRouter(prefix="/pedidos", tags=["pedidos"])


def _load_pedido(id_pedido: int) -> PedidoOut:
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                select id_pedido, numero_pedido, id_cliente, total::float, fecha,
                       lugar, numero_mesa, estado, metodo_pago,
                       coalesce(aviso_cliente, false),
                       nota, contacto_nombre, contacto_telefono
                from pedido where id_pedido = %s
                """,
                (id_pedido,),
            )
            p = cur.fetchone()
            if not p:
                raise HTTPException(status_code=404, detail="Pedido no encontrado")
            cur.execute(
                """
                select d.id_detalle, d.id_seleccionable, s.nombre,
                       coalesce(d.cantidad_efectiva, d.cantidad), d.precio_unitario::float
                from detalle_pedido d
                join seleccionable s on s.id_seleccionable = d.id_seleccionable
                where d.id_pedido = %s
                order by d.id_detalle
                """,
                (id_pedido,),
            )
            lineas = cur.fetchall()

    return PedidoOut(
        id_pedido=p[0],
        numero_pedido=p[1],
        id_cliente=p[2],
        total=float(p[3]),
        fecha=p[4],
        lugar=p[5],
        numero_mesa=p[6],
        estado=p[7],
        metodo_pago=p[8],
        aviso_cliente=bool(p[9]),
        nota=p[10],
        contacto_nombre=p[11],
        contacto_telefono=p[12],
        lineas=[
            PedidoLineaOut(
                id_detalle=l[0],
                id_seleccionable=l[1],
                nombre=l[2],
                cantidad=l[3],
                precio_unitario=float(l[4]),
            )
            for l in lineas
        ],
    )


def _phone_digits(raw: str) -> str:
    return "".join(ch for ch in raw if ch.isdigit())


def _ensure_guest_cliente(
    cur,
    nombre: str,
    telefono: str,
    *,
    canal: str = "domicilio",
    numero_mesa: str | None = None,
) -> int:
    """Cliente técnico para invitado (sin Cognito real).

    Con celular: reutiliza por teléfono.
    En local/para llevar sin celular: cliente anónimo por mesa (o genérico).
    """
    digits = _phone_digits(telefono)
    if len(digits) >= 7:
        sub = f"guest-{digits}"[:64]
        correo = f"guest-{digits}@guest.whopperking.local"
        phone = telefono.strip()
        display = (nombre or "").strip() or "Invitado"
    else:
        mesa_digits = "".join(ch for ch in (numero_mesa or "") if ch.isdigit())
        if canal in ("local", "para_llevar") and mesa_digits:
            key = f"mesa-{mesa_digits}"
            display = (nombre or "").strip() or f"Mesa {mesa_digits}"
        elif canal in ("local", "para_llevar"):
            key = "local-anon"
            display = (nombre or "").strip() or (
                "Para llevar" if canal == "para_llevar" else "Cliente en local"
            )
        else:
            raise HTTPException(
                status_code=400, detail="Falta el nombre o el teléfono."
            )
        sub = f"guest-{key}"[:64]
        correo = f"guest-{key}@guest.whopperking.local"
        # Teléfono sintético solo para cumplir NOT NULL / unicidad técnica
        phone = f"000{mesa_digits.zfill(7)}" if mesa_digits else "0000000000"

    cur.execute(
        """
        select id_cliente from cliente
        where telefono = %s
           or cognito_sub = %s
           or regexp_replace(coalesce(telefono, ''), '[^0-9]', '', 'g') = %s
        limit 1
        """,
        (phone, sub, _phone_digits(phone)),
    )
    row = cur.fetchone()
    if row:
        cur.execute(
            """
            update cliente set nombre = %s, telefono = %s
            where id_cliente = %s
            """,
            (display, phone, row[0]),
        )
        return row[0]
    cur.execute(
        """
        insert into cliente (cognito_sub, correo, nombre, telefono)
        values (%s, %s, %s, %s)
        returning id_cliente
        """,
        (sub, correo, display, phone),
    )
    return cur.fetchone()[0]


def _format_entrega_nota(entrega) -> str:
    parts = [f"Dirección: {entrega.direccion}"]
    if entrega.barrio:
        parts.append(f"Barrio: {entrega.barrio}")
    if entrega.apartamento:
        parts.append(f"Apto/torre: {entrega.apartamento}")
    if entrega.indicacion_adicional:
        parts.append(f"Indicaciones: {entrega.indicacion_adicional}")
    parts.append("Ciudad: Pasto, Nariño")
    return "\n".join(parts)


def _insert_pedido(
    cur,
    *,
    id_cliente: int,
    total: float,
    canal: str,
    numero_mesa: str | None,
    lineas: list,
    precios: dict,
    contacto_nombre: str | None = None,
    contacto_telefono: str | None = None,
    nota: str | None = None,
    metodo_pago: str | None = None,
    estado: str = "recibido",
) -> int:
    numero = _nuevo_numero_pedido(canal)
    cur.execute(
        """
        insert into pedido (
          id_cliente, total, fecha, numero_pedido, lugar, numero_mesa, estado,
          metodo_pago, nota, contacto_nombre, contacto_telefono
        ) values (%s, %s, now(), %s, %s, %s, %s, %s, %s, %s, %s)
        returning id_pedido
        """,
        (
            id_cliente,
            total,
            numero,
            canal,
            numero_mesa,
            estado,
            metodo_pago,
            nota,
            contacto_nombre,
            contacto_telefono,
        ),
    )
    id_pedido = cur.fetchone()[0]
    for linea in lineas:
        cur.execute(
            """
            insert into detalle_pedido (
              id_pedido, id_seleccionable, cantidad, precio_unitario
            ) values (%s, %s, %s, %s)
            """,
            (
                id_pedido,
                linea.id_seleccionable,
                linea.cantidad,
                precios[linea.id_seleccionable][0],
            ),
        )
    return id_pedido


def _precios_lineas(cur, ids: list[int]) -> dict:
    cur.execute(
        """
        select id_seleccionable, precio::float, nombre
        from seleccionable where id_seleccionable = any(%s)
        """,
        (ids,),
    )
    precios = {r[0]: (float(r[1]), r[2]) for r in cur.fetchall()}
    missing = [i for i in ids if i not in precios]
    if missing:
        raise HTTPException(
            status_code=400, detail=f"Seleccionables inexistentes: {missing}"
        )
    return precios


@router.post("/invitado", response_model=PedidoOut, status_code=201)
def crear_pedido_invitado(body: PedidoInvitadoCreate):
    """HU-002 - Pedido sin cuenta. La dirección de domicilio va en el pedido, no en libreta."""
    nombre = (body.nombre or "").strip()
    telefono = (body.telefono or "").strip()
    if not nombre or len(_phone_digits(telefono)) < 7:
        raise HTTPException(status_code=400, detail="Falta el nombre o el teléfono.")
    if body.canal == "domicilio" and body.entrega is None:
        raise HTTPException(
            status_code=400,
            detail="Para domicilio indica la dirección de entrega de este pedido.",
        )

    ids = [l.id_seleccionable for l in body.lineas]
    metodo = None
    estado = "recibido"
    if body.metodo_pago:
        metodo = (
            "datafono"
            if body.metodo_pago in ("datáfono", "datafono")
            else body.metodo_pago
        )
        estado = "pagado" if metodo == "en_linea" else "por_cobrar"

    nota = _format_entrega_nota(body.entrega) if body.entrega else None

    with get_conn() as conn:
        with conn.cursor() as cur:
            precios = _precios_lineas(cur, ids)
            total = sum(
                precios[l.id_seleccionable][0] * l.cantidad for l in body.lineas
            )
            id_cliente = _ensure_guest_cliente(cur, nombre, telefono)
            id_pedido = _insert_pedido(
                cur,
                id_cliente=id_cliente,
                total=total,
                canal=body.canal,
                numero_mesa=body.numero_mesa,
                lineas=body.lineas,
                precios=precios,
                contacto_nombre=nombre,
                contacto_telefono=telefono,
                nota=nota,
                metodo_pago=metodo,
                estado=estado,
            )
            conn.commit()

    return _load_pedido(id_pedido)


@router.post("", response_model=PedidoOut, status_code=201)
def crear_pedido(body: PedidoCreate, cliente: dict = Depends(require_cliente)):
    """HU-02 - Armar y enviar pedido (estado recibido). No descuenta inventario."""
    ids = [l.id_seleccionable for l in body.lineas]
    nota = _format_entrega_nota(body.entrega) if body.entrega else None
    contacto_nombre = (body.contacto_nombre or "").strip() or None
    contacto_telefono = (body.contacto_telefono or "").strip() or None
    with get_conn() as conn:
        with conn.cursor() as cur:
            precios = _precios_lineas(cur, ids)
            total = sum(
                precios[l.id_seleccionable][0] * l.cantidad for l in body.lineas
            )
            id_pedido = _insert_pedido(
                cur,
                id_cliente=cliente["id_cliente"],
                total=total,
                canal=body.canal,
                numero_mesa=body.numero_mesa,
                lineas=body.lineas,
                precios=precios,
                contacto_nombre=contacto_nombre,
                contacto_telefono=contacto_telefono,
                nota=nota,
            )
            conn.commit()

    return _load_pedido(id_pedido)


@router.get("/{id_pedido}", response_model=PedidoOut)
def obtener_pedido(id_pedido: int, cliente: dict = Depends(require_cliente)):
    """HU-04 - Estado del pedido (aviso cuando pase a confirmado)."""
    pedido = _load_pedido(id_pedido)
    if pedido.id_cliente != cliente["id_cliente"]:
        # Staff a veces tiene fila en `cliente`; el detalle admin está en
        # GET /api/v1/pedidos/{id}/detalle — mensaje claro si chocan rutas.
        from ..auth import is_admin_user

        jwt_user = cliente.get("jwt") or {}
        if is_admin_user(jwt_user):
            raise HTTPException(
                status_code=403,
                detail="Usa GET /api/v1/pedidos/{id}/detalle para personal del local",
            )
        raise HTTPException(status_code=403, detail="Pedido de otro cliente")
    return pedido


@router.post("/{id_pedido}/pago", response_model=PedidoOut)
def registrar_pago(
    id_pedido: int,
    body: PedidoPagoIn,
    cliente: dict = Depends(require_cliente),
):
    """HU-03 - Pago opcional. No guarda datos de tarjeta."""
    pedido = _load_pedido(id_pedido)
    if pedido.id_cliente != cliente["id_cliente"]:
        raise HTTPException(status_code=403, detail="Pedido de otro cliente")

    metodo = "datafono" if body.metodo in ("datáfono", "datafono") else body.metodo
    estado = "pagado" if metodo == "en_linea" else "por_cobrar"

    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                update pedido
                set estado = %s, metodo_pago = %s
                where id_pedido = %s
                """,
                (estado, metodo, id_pedido),
            )
            conn.commit()

    return _load_pedido(id_pedido)
