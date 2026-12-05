"""Integración Loyverse: importar ventas POS y estado de sync (HU-009 / HU-005)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from ..auth import require_admin
from ..config import get_settings
from ..db import get_conn
from ..loyverse import ensure_demo_canal_ventas, sync_receipts_and_stock

router = APIRouter(prefix="/api/v1/integraciones/loyverse", tags=["integraciones"])


@router.post("/sincronizar")
async def sincronizar_loyverse(
    days_back: int = Query(30, ge=1, le=90),
    user: dict = Depends(require_admin),
):
    """HU-009 - Lee recibos del POS, guarda ventas y descuenta ficha."""
    actor = str(user.get("sub") or user.get("email") or "")[:128] or None
    result = await sync_receipts_and_stock(
        get_settings(),
        actor_sub=actor,
        days_back=days_back,
    )
    # Datos demo para Comparar canales (Ventas ≠ Utilidades) visibles en la UI.
    demo = ensure_demo_canal_ventas()
    if isinstance(result, dict):
        result = {**result, "demo_canal": demo}
        if result.get("status") == "skipped":
            result["mensaje"] = (
                "POS sin token o sin ventas nuevas; se cargaron ventas demo "
                "por canal para Estadísticas."
            )
            result["status"] = "ok"
            result["importados"] = demo.get("demo_recibos", 0)
    return result


@router.get("/estado")
def estado_loyverse(_user: dict = Depends(require_admin)):
    settings = get_settings()
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                select ultima_sync_en, ultimo_resultado, recibos_importados, errores
                from loyverse_sync_estado where id = 1
                """
            )
            row = cur.fetchone()
            cur.execute("select count(*) from venta_loyverse")
            n_ventas = cur.fetchone()[0]
            cur.execute("select count(*) from venta_loyverse_linea")
            n_lineas = cur.fetchone()[0]
    return {
        "token_configured": bool(settings.loyverse_token),
        "store_id": settings.loyverse_store_id or None,
        "ultima_sync_en": row[0].isoformat() if row and row[0] else None,
        "ultimo_resultado": row[1] if row else None,
        "recibos_importados_acum": row[2] if row else 0,
        "errores": row[3] if row else None,
        "ventas_en_neon": n_ventas,
        "lineas_en_neon": n_lineas,
    }
