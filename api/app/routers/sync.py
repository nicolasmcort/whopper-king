from fastapi import APIRouter, Depends

from ..auth import require_admin, require_sync_secret
from ..config import get_settings
from ..loyverse import push_catalog, sync_catalog, sync_receipts_and_stock

router = APIRouter(tags=["sync"])


@router.post("/sync/loyverse")
async def sync_loyverse(_: None = Depends(require_sync_secret)):
    """Pull horario: catálogo + recibos POS → Neon."""
    settings = get_settings()
    catalog = await sync_catalog(settings)
    ventas = await sync_receipts_and_stock(settings, actor_sub="scheduler")
    return {"catalog": catalog, "ventas": ventas}


@router.post("/sync/loyverse/pull")
async def sync_loyverse_pull(user: dict = Depends(require_admin)):
    """Pull bajo demanda: catálogo + ventas Loyverse."""
    settings = get_settings()
    actor = str(user.get("sub") or user.get("email") or "")[:128] or None
    catalog = await sync_catalog(settings)
    ventas = await sync_receipts_and_stock(settings, actor_sub=actor)
    return {"catalog": catalog, "ventas": ventas}


@router.post("/sync/loyverse/push")
async def sync_loyverse_push(_user: dict = Depends(require_admin)):
    """Push: Neon → Loyverse (manual desde admin / tras cambios locales)."""
    settings = get_settings()
    return await push_catalog(settings)
