from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field


class DireccionIn(BaseModel):
    nombre: str = Field(min_length=1, max_length=100)
    direccion: str = Field(min_length=1, max_length=255)
    barrio: str | None = None
    apartamento: str | None = None
    indicacion_adicional: str | None = None
    predeterminado: bool = False


class DireccionOut(DireccionIn):
    id_direccion: int
    id_cliente: int


class ClienteCreate(BaseModel):
    nombre: str = Field(min_length=1, max_length=100)
    # HU-001 pide teléfono en el registro de la UI; null solo para bootstrap (p. ej. Google).
    telefono: str | None = Field(default=None, max_length=20)
    correo: EmailStr | None = None
    direccion: DireccionIn | None = None
    # RNF-28 - Ley 1581 — autorización explícita del titular
    consentimiento_tratamiento: bool = False


class ClienteUpdate(BaseModel):
    nombre: str | None = Field(default=None, max_length=100)
    telefono: str | None = Field(default=None, max_length=20)
    correo: EmailStr | None = None


class ClienteConsentIn(BaseModel):
    """Registrar o confirmar autorización de tratamiento (RNF-28)."""

    consentimiento_tratamiento: bool = True


class ClienteOut(BaseModel):
    id_cliente: int
    cognito_sub: str | None = None
    correo: str
    nombre: str
    telefono: str | None = None
    direcciones: list[DireccionOut] = []
    consentimiento_tratamiento: bool = False
    consentimiento_fecha: datetime | None = None
    consentimiento_finalidad: str | None = None


class ClienteLookupOut(BaseModel):
    """HU-001: si el teléfono ya existe, devolver datos previos (sin correo ni Cognito)."""

    nombre: str
    telefono: str | None = None
    direcciones: list[DireccionOut] = []


class MenuItemOut(BaseModel):
    id_seleccionable: int
    tipo: str
    nombre: str
    precio: float
    descripcion: str | None = None
    categoria: str | None = None
    subcategoria: str | None = None


class MenuItemAdminCreate(BaseModel):
    nombre: str = Field(min_length=1, max_length=150)
    precio: float = Field(gt=0)
    descripcion: str | None = None
    categoria: str | None = Field(default="hamburguesas", max_length=100)
    subcategoria: str | None = None
    tipo: str | None = Field(default=None, max_length=30)


class MenuItemAdminUpdate(BaseModel):
    nombre: str | None = Field(default=None, min_length=1, max_length=150)
    precio: float | None = Field(default=None, gt=0)
    descripcion: str | None = None
    categoria: str | None = Field(default=None, max_length=100)
    subcategoria: str | None = None
    tipo: str | None = Field(default=None, max_length=30)


class PedidoLineaIn(BaseModel):
    id_seleccionable: int
    cantidad: int = Field(ge=1)


class EntregaInvitadoIn(BaseModel):
    """Dirección de este pedido. No se guarda en la libreta del cliente."""

    direccion: str = Field(min_length=3, max_length=255)
    barrio: str | None = Field(default=None, max_length=100)
    apartamento: str | None = Field(default=None, max_length=50)
    indicacion_adicional: str | None = None


class PedidoCreate(BaseModel):
    canal: Literal["local", "domicilio", "para_llevar"] = "local"
    numero_mesa: str | None = None
    lineas: list[PedidoLineaIn] = Field(min_length=1)
    # Opcional: otra dirección / contacto para este domicilio (cuenta con checkbox desmarcado)
    entrega: EntregaInvitadoIn | None = None
    contacto_nombre: str | None = Field(default=None, max_length=100)
    contacto_telefono: str | None = Field(default=None, max_length=20)


class PedidoInvitadoCreate(BaseModel):
    """HU-002 - Pedido sin sesión Cognito.

    En local / para llevar el contacto es opcional (mesa basta).
    En domicilio sí se exige nombre + celular (+ entrega).
    """

    canal: Literal["local", "domicilio", "para_llevar"] = "domicilio"
    numero_mesa: str | None = None
    lineas: list[PedidoLineaIn] = Field(min_length=1)
    nombre: str = Field(default="", max_length=100)
    telefono: str = Field(default="", max_length=20)
    entrega: EntregaInvitadoIn | None = None
    metodo_pago: Literal[
        "en_linea", "efectivo", "nequi", "breb", "datáfono", "datafono"
    ] | None = None


class PedidoPagoIn(BaseModel):
    metodo: Literal["en_linea", "efectivo", "nequi", "breb", "datáfono", "datafono"] = (
        "efectivo"
    )


class PedidoLineaOut(BaseModel):
    id_detalle: int
    id_seleccionable: int
    nombre: str | None = None
    cantidad: int
    precio_unitario: float


class PedidoOut(BaseModel):
    id_pedido: int
    numero_pedido: str
    id_cliente: int
    total: float
    fecha: datetime
    lugar: str | None
    numero_mesa: str | None
    estado: str
    metodo_pago: str | None = None
    aviso_cliente: bool = False
    nota: str | None = None
    contacto_nombre: str | None = None
    contacto_telefono: str | None = None
    lineas: list[PedidoLineaOut] = []


class PqrsCreate(BaseModel):
    tipo: Literal["peticion", "queja", "reclamo", "sugerencia"] = "peticion"
    descripcion: str = Field(min_length=5)
    evidencia: str | None = None


class PqrsOut(BaseModel):
    id_pqrs: int
    tipo: str
    descripcion: str
    evidencia: str | None
    num_radicado: str
    id_cliente: int
    creado_en: datetime | None = None
    estado: str = "abierta"
    fecha_limite: datetime | date | None = None  # date from DB
    respuesta: str | None = None
    atendido_en: datetime | None = None
    vencida: bool = False
