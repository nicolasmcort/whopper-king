from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .db import ping_db
from .routers import (
    admin_menu,
    admin_ops,
    clientes,
    cocina,
    conteo,
    direcciones,
    integraciones,
    menu,
    pedidos,
    pqrs,
    sync,
)

app = FastAPI(
    title="Whopper King API",
    version="0.2.0",
    description="API modular provisional — flujo cliente (HU-01..04 + PQRS).",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://whopper-king.pages.dev",
        "https://whopper-king-admin.pages.dev",
        "https://3-145-177-172.sslip.io",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
    ],
    allow_origin_regex=r"https://.*\.whopper-king(-admin)?\.pages\.dev",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

API_V1 = "/api/v1"
app.include_router(clientes.router, prefix=API_V1)
app.include_router(menu.router, prefix=API_V1)
app.include_router(pedidos.router, prefix=API_V1)
app.include_router(direcciones.router, prefix=API_V1)
app.include_router(pqrs.router, prefix=API_V1)
app.include_router(admin_menu.router, prefix=API_V1)
app.include_router(admin_ops.router, prefix=API_V1)
app.include_router(cocina.router, prefix=API_V1)
app.include_router(conteo.router, prefix=API_V1)
app.include_router(integraciones.router)  # /api/v1/integraciones/...
app.include_router(sync.router)  # /sync/loyverse (+ /push)


@app.get("/health")
def health():
    settings = get_settings()
    db_status = "unconfigured"
    try:
        if settings.database_url:
            ping_db()
            db_status = "ok"
    except Exception as exc:  # noqa: BLE001
        db_status = f"error:{type(exc).__name__}"

    return {
        "status": "ok",
        "service": settings.app_name,
        "version": "0.2.0",
        "cognito_pool": bool(settings.cognito_user_pool_id),
        "database": db_status,
        "loyverse": "configured" if settings.loyverse_token else "pending",
        "modules": [
            "clientes",
            "menu",
            "pedidos",
            "direcciones",
            "pqrs",
            "admin_menu",
            "admin_ops",
            "cocina",
            "conteo",
            "integraciones",
            "sync",
        ],
    }


@app.get("/me")
async def me_legacy():
    """Compat: usar GET /api/v1/clientes/me con Bearer."""
    return {
        "hint": "GET /api/v1/clientes/me",
        "docs": "/docs",
    }
