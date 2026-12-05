"""Sync catálogo Loyverse → Neon (seleccionable)."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

import httpx

from .config import Settings
from .db import get_conn
from .stock_peps import descontar_insumo_peps, reponer_insumo

LOYVERSE_BASE = "https://api.loyverse.com/v1.0"

CATEGORY_SLUG = {
    "Hamburguesas": "hamburguesas",
    "Acompanamientos": "acompanamientos",
    "Acompañamientos": "acompanamientos",
    "Bebidas": "bebidas",
    "Combos": "combos",
}

SLUG_TO_LOYVERSE_CAT = {
    "hamburguesas": "Hamburguesas",
    "acompanamientos": "Acompanamientos",
    "bebidas": "Bebidas",
    "combos": "Combos",
}


def _price_from_variant(variant: dict[str, Any], store_id: str | None) -> float:
    if store_id:
        for st in variant.get("stores") or []:
            if st.get("store_id") == store_id and st.get("price") is not None:
                return float(st["price"])
    if variant.get("default_price") is not None:
        return float(variant["default_price"])
    return 0.0


def _tipo_for_category(cat_name: str | None) -> str:
    if not cat_name:
        return "producto"
    if cat_name.lower().startswith("combo"):
        return "combo"
    return "producto"


def _upsert_item(
    cur: Any,
    *,
    tipo: str,
    nombre: str,
    price: float,
    desc: str | None,
    categoria: str,
    loy_item: str,
    loy_var: str | None,
) -> None:
    cur.execute(
        """
        UPDATE seleccionable
        SET tipo = %s,
            nombre = %s,
            precio = %s,
            descripcion = %s,
            categoria = %s,
            loyverse_variant_id = %s
        WHERE loyverse_item_id = %s
        """,
        (tipo, nombre, price, desc, categoria, loy_var, loy_item),
    )
    if cur.rowcount:
        return

    cur.execute(
        """
        UPDATE seleccionable
        SET precio = %s,
            descripcion = COALESCE(%s, descripcion),
            categoria = COALESCE(%s, categoria),
            tipo = %s,
            loyverse_item_id = %s,
            loyverse_variant_id = %s
        WHERE nombre = %s AND (loyverse_item_id IS NULL OR loyverse_item_id = %s)
        """,
        (price, desc, categoria, tipo, loy_item, loy_var, nombre, loy_item),
    )
    if cur.rowcount:
        return

    cur.execute(
        """
        INSERT INTO seleccionable (
          tipo, nombre, precio, descripcion, categoria,
          loyverse_item_id, loyverse_variant_id
        ) VALUES (%s, %s, %s, %s, %s, %s, %s)
        """,
        (tipo, nombre, price, desc, categoria, loy_item, loy_var),
    )


async def sync_catalog(settings: Settings) -> dict[str, Any]:
    if not settings.loyverse_token:
        return {
            "status": "skipped",
            "reason": "LOYVERSE_TOKEN pendiente",
        }

    headers = {"Authorization": f"Bearer {settings.loyverse_token}"}
    store_id = settings.loyverse_store_id or None

    async with httpx.AsyncClient(timeout=45.0) as client:
        stores_r = await client.get(f"{LOYVERSE_BASE}/stores", headers=headers)
        cats_r = await client.get(f"{LOYVERSE_BASE}/categories", headers=headers)
        items_r = await client.get(
            f"{LOYVERSE_BASE}/items",
            headers=headers,
            params={"limit": 250},
        )

    if not items_r.is_success:
        return {
            "status": "error",
            "items_http": items_r.status_code,
            "body": items_r.text[:400],
        }

    cat_by_id: dict[str, str] = {}
    if cats_r.is_success:
        for c in cats_r.json().get("categories") or []:
            cat_by_id[c["id"]] = c.get("name") or ""

    items = items_r.json().get("items") or []
    upserted = 0
    skipped = 0

    with get_conn() as conn:
        with conn.cursor() as cur:
            for item in items:
                if item.get("deleted_at"):
                    skipped += 1
                    continue
                variants = item.get("variants") or []
                if not variants:
                    skipped += 1
                    continue
                variant = variants[0]
                price = _price_from_variant(variant, store_id)
                nombre = (item.get("item_name") or "").strip()
                if not nombre:
                    skipped += 1
                    continue
                cat_name = cat_by_id.get(item.get("category_id") or "", "")
                categoria = CATEGORY_SLUG.get(cat_name, (cat_name or "otros").lower())
                tipo = _tipo_for_category(cat_name)
                _upsert_item(
                    cur,
                    tipo=tipo,
                    nombre=nombre,
                    price=price,
                    desc=item.get("description"),
                    categoria=categoria,
                    loy_item=item["id"],
                    loy_var=variant.get("variant_id"),
                )
                upserted += 1
        conn.commit()

    store_name = None
    if stores_r.is_success:
        for s in stores_r.json().get("stores") or []:
            if not store_id or s.get("id") == store_id:
                store_name = s.get("name")
                break

    return {
        "status": "ok",
        "store_id": store_id,
        "store_name": store_name,
        "items_http": items_r.status_code,
        "categories_http": cats_r.status_code,
        "items_remote": len(items),
        "categories_remote": len(cat_by_id),
        "upserted": upserted,
        "skipped": skipped,
    }


async def _ensure_category(
    client: httpx.AsyncClient,
    headers: dict[str, str],
    cache: dict[str, str],
    categoria_slug: str | None,
) -> str | None:
    """Devuelve category_id Loyverse; crea la categoría si no existe."""
    label = SLUG_TO_LOYVERSE_CAT.get(
        (categoria_slug or "otros").lower(),
        (categoria_slug or "Otros").capitalize(),
    )
    # cache: name -> id
    if label in cache:
        return cache[label]
    # refresh once
    if not cache:
        r = await client.get(f"{LOYVERSE_BASE}/categories", headers=headers)
        if r.is_success:
            for c in r.json().get("categories") or []:
                cache[c["name"]] = c["id"]
        if label in cache:
            return cache[label]
    r = await client.post(
        f"{LOYVERSE_BASE}/categories",
        headers=headers,
        json={"name": label},
    )
    if r.is_success:
        cid = r.json()["id"]
        cache[label] = cid
        return cid
    # si ya existe u otro error, re-listar
    r2 = await client.get(f"{LOYVERSE_BASE}/categories", headers=headers)
    if r2.is_success:
        for c in r2.json().get("categories") or []:
            cache[c["name"]] = c["id"]
        return cache.get(label)
    return None


async def push_item_to_loyverse(
    settings: Settings,
    *,
    nombre: str,
    precio: float,
    descripcion: str | None,
    categoria: str | None,
    loyverse_item_id: str | None = None,
    loyverse_variant_id: str | None = None,
) -> dict[str, Any]:
    """Crea o actualiza un ítem en Loyverse al instante (app → POS)."""
    if not settings.loyverse_token:
        return {"status": "skipped", "reason": "LOYVERSE_TOKEN pendiente"}

    headers = {
        "Authorization": f"Bearer {settings.loyverse_token}",
        "Content-Type": "application/json",
    }
    store_id = settings.loyverse_store_id or None
    cat_cache: dict[str, str] = {}

    async with httpx.AsyncClient(timeout=45.0) as client:
        category_id = await _ensure_category(
            client, headers, cat_cache, categoria
        )
        payload: dict[str, Any] = {
            "item_name": nombre,
            "description": descripcion or "",
            "category_id": category_id,
            "variants": [
                {
                    "cost": 0,
                    "default_pricing_type": "FIXED",
                    "default_price": float(precio),
                    "stores": (
                        [
                            {
                                "store_id": store_id,
                                "pricing_type": "FIXED",
                                "price": float(precio),
                                "available_for_sale": True,
                            }
                        ]
                        if store_id
                        else []
                    ),
                }
            ],
        }

        if loyverse_item_id:
            # Actualizar ítem existente
            if loyverse_variant_id:
                payload["variants"][0]["variant_id"] = loyverse_variant_id
            r = await client.put(
                f"{LOYVERSE_BASE}/items/{loyverse_item_id}",
                headers=headers,
                json=payload,
            )
            if not r.is_success:
                return {
                    "status": "error",
                    "action": "update",
                    "http": r.status_code,
                    "body": r.text[:400],
                }
            data = r.json()
            variant = (data.get("variants") or [{}])[0]
            return {
                "status": "ok",
                "action": "update",
                "loyverse_item_id": data.get("id") or loyverse_item_id,
                "loyverse_variant_id": variant.get("variant_id")
                or loyverse_variant_id,
            }

        r = await client.post(
            f"{LOYVERSE_BASE}/items", headers=headers, json=payload
        )
        if not r.is_success:
            return {
                "status": "error",
                "action": "create",
                "http": r.status_code,
                "body": r.text[:400],
            }
        data = r.json()
        variant = (data.get("variants") or [{}])[0]
        return {
            "status": "ok",
            "action": "create",
            "loyverse_item_id": data["id"],
            "loyverse_variant_id": variant.get("variant_id"),
        }


async def ensure_insumo_tracked(
    settings: Settings,
    *,
    nombre: str,
    unidad: str,
    loyverse_item_id: str | None = None,
    loyverse_variant_id: str | None = None,
) -> dict[str, Any]:
    """Crea/actualiza un ítem track_stock en Loyverse para un insumo de ficha."""
    if not settings.loyverse_token:
        return {"status": "skipped", "reason": "LOYVERSE_TOKEN pendiente"}

    headers = {
        "Authorization": f"Bearer {settings.loyverse_token}",
        "Content-Type": "application/json",
    }
    store_id = settings.loyverse_store_id or None
    cat_cache: dict[str, str] = {}
    label = f"Insumo - {nombre}"

    async with httpx.AsyncClient(timeout=45.0) as client:
        category_id = await _ensure_category(client, headers, cat_cache, "otros")
        payload: dict[str, Any] = {
            "item_name": label,
            "description": f"Insumo Whopper King ({unidad})",
            "category_id": category_id,
            "track_stock": True,
            "variants": [
                {
                    "cost": 0,
                    "default_pricing_type": "FIXED",
                    "default_price": 0,
                    "stores": (
                        [
                            {
                                "store_id": store_id,
                                "pricing_type": "FIXED",
                                "price": 0,
                                "available_for_sale": False,
                            }
                        ]
                        if store_id
                        else []
                    ),
                }
            ],
        }
        if loyverse_item_id:
            if loyverse_variant_id:
                payload["variants"][0]["variant_id"] = loyverse_variant_id
            r = await client.put(
                f"{LOYVERSE_BASE}/items/{loyverse_item_id}",
                headers=headers,
                json=payload,
            )
        else:
            r = await client.post(
                f"{LOYVERSE_BASE}/items", headers=headers, json=payload
            )
        if not r.is_success:
            return {
                "status": "error",
                "http": r.status_code,
                "body": r.text[:400],
            }
        data = r.json()
        variant = (data.get("variants") or [{}])[0]
        return {
            "status": "ok",
            "loyverse_item_id": data.get("id") or loyverse_item_id,
            "loyverse_variant_id": variant.get("variant_id") or loyverse_variant_id,
        }


async def set_inventory_level(
    settings: Settings,
    *,
    variant_id: str,
    stock_after: float,
) -> dict[str, Any]:
    """POST /inventory con stock_after absoluto (fuente de verdad = Neon)."""
    if not settings.loyverse_token:
        return {"status": "skipped", "reason": "LOYVERSE_TOKEN pendiente"}
    store_id = settings.loyverse_store_id
    if not store_id:
        return {"status": "skipped", "reason": "LOYVERSE_STORE_ID pendiente"}
    if not variant_id:
        return {"status": "skipped", "reason": "sin variant_id"}

    headers = {
        "Authorization": f"Bearer {settings.loyverse_token}",
        "Content-Type": "application/json",
    }
    body = {
        "inventory_levels": [
            {
                "variant_id": variant_id,
                "store_id": store_id,
                "stock_after": max(0.0, float(stock_after)),
            }
        ]
    }
    async with httpx.AsyncClient(timeout=45.0) as client:
        r = await client.post(
            f"{LOYVERSE_BASE}/inventory", headers=headers, json=body
        )
    if not r.is_success:
        return {
            "status": "error",
            "http": r.status_code,
            "body": r.text[:400],
        }
    levels = (r.json() or {}).get("inventory_levels") or []
    return {
        "status": "ok",
        "variant_id": variant_id,
        "in_stock": (levels[0].get("in_stock") if levels else stock_after),
    }


async def sync_insumo_stock_to_loyverse(
    settings: Settings,
    *,
    id_insumo: int,
) -> dict[str, Any]:
    """
    Asegura ítem track_stock en Loyverse y fija stock = cantidad_actual Neon.
    Best-effort: no revierte Neon si Loyverse falla.
    """
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                select nombre, unidad, cantidad_actual::float,
                       loyverse_item_id, loyverse_variant_id
                from insumo where id_insumo = %s
                """,
                (id_insumo,),
            )
            row = cur.fetchone()
    if not row:
        return {"status": "error", "reason": "insumo no encontrado"}

    nombre, unidad, qty, loy_id, loy_var = row
    ensured = await ensure_insumo_tracked(
        settings,
        nombre=nombre,
        unidad=unidad,
        loyverse_item_id=loy_id,
        loyverse_variant_id=loy_var,
    )
    if ensured.get("status") != "ok":
        return {"id_insumo": id_insumo, "insumo": nombre, **ensured}

    loy_id = ensured["loyverse_item_id"]
    loy_var = ensured["loyverse_variant_id"]
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                update insumo
                set loyverse_item_id = %s, loyverse_variant_id = %s
                where id_insumo = %s
                """,
                (loy_id, loy_var, id_insumo),
            )
        conn.commit()

    level = await set_inventory_level(
        settings, variant_id=loy_var, stock_after=float(qty)
    )
    return {
        "id_insumo": id_insumo,
        "insumo": nombre,
        "neon_qty": qty,
        "loyverse_item_id": loy_id,
        "loyverse_variant_id": loy_var,
        **level,
    }


async def sync_insumos_stock_batch(
    settings: Settings, id_insumos: list[int]
) -> list[dict[str, Any]]:
    seen: set[int] = set()
    out: list[dict[str, Any]] = []
    for iid in id_insumos:
        if iid in seen:
            continue
        seen.add(iid)
        out.append(await sync_insumo_stock_to_loyverse(settings, id_insumo=iid))
    return out


def _canal_from_receipt(receipt: dict[str, Any]) -> str:
    """Canal salón/llevar/domicilio desde nota o dining_option."""
    note = (receipt.get("note") or "").strip().lower()
    if "canal:" in note:
        raw = note.split("canal:", 1)[1].split()[0].strip(" ,;")
        aliases = {
            "local": "local",
            "salon": "local",
            "salón": "local",
            "restaurante": "local",
            "domicilio": "domicilio",
            "delivery": "domicilio",
            "para_llevar": "para_llevar",
            "llevar": "para_llevar",
            "takeaway": "para_llevar",
        }
        return aliases.get(raw, raw or "local")
    dining = (receipt.get("dining_option") or "").strip().lower()
    if "domicilio" in dining or "delivery" in dining or "home" in dining:
        return "domicilio"
    if "llevar" in dining or "take" in dining or "pickup" in dining:
        return "para_llevar"
    if "dine" in dining or "salon" in dining or "salón" in dining or "mesa" in dining:
        return "local"
    return "local"


def ensure_demo_canal_ventas() -> dict[str, Any]:
    """
    Recibos DEMO-CANAL-* para Comparar canales (Ventas vs Utilidades).
    Domicilio: combos + papas/gaseosa (sin ficha → suben ventas).
    Salón: Pollo (mejor margen). No descuenta inventario.
    """
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "DELETE FROM venta_loyverse_linea WHERE receipt_number LIKE 'DEMO-CANAL-%'"
            )
            cur.execute(
                "DELETE FROM venta_loyverse WHERE receipt_number LIKE 'DEMO-CANAL-%'"
            )
            now = datetime.now(timezone.utc)
            headers = [
                # receipt, hours_ago, total, canal
                ("DEMO-CANAL-DOM-1", 2, 73200, "domicilio"),
                ("DEMO-CANAL-DOM-2", 24, 77600, "domicilio"),
                ("DEMO-CANAL-DOM-3", 72, 49300, "domicilio"),
                ("DEMO-CANAL-LOC-1", 3, 53700, "local"),
                ("DEMO-CANAL-LOC-2", 48, 53700, "local"),
                ("DEMO-CANAL-LLV-1", 28, 18900, "para_llevar"),
            ]
            for number, hours_ago, total, canal in headers:
                cur.execute(
                    """
                    INSERT INTO venta_loyverse (
                      receipt_number, store_id, receipt_date, total_money,
                      canal, note, stock_descontado
                    ) VALUES (%s, 'demo', %s, %s, %s, %s, true)
                    """,
                    (
                        number,
                        now - timedelta(hours=hours_ago),
                        total,
                        canal,
                        f"canal:{canal} demo UI comparar",
                    ),
                )
            lines = [
                ("DEMO-CANAL-DOM-1", "Maxi Combo Whopper", 2, 29900),
                ("DEMO-CANAL-DOM-1", "Papas grandes", 1, 8900),
                ("DEMO-CANAL-DOM-1", "Gaseosa 400ml", 1, 4500),
                ("DEMO-CANAL-DOM-2", "Maxi Combo Whopper", 2, 29900),
                ("DEMO-CANAL-DOM-2", "Papas grandes", 2, 8900),
                ("DEMO-CANAL-DOM-3", "Maxi Combo Whopper", 1, 29900),
                ("DEMO-CANAL-DOM-3", "Papas grandes", 1, 8900),
                ("DEMO-CANAL-DOM-3", "Gaseosa 400ml", 1, 4500),
                ("DEMO-CANAL-LOC-1", "Pollo Whopper King", 3, 17900),
                ("DEMO-CANAL-LOC-2", "Pollo Whopper King", 2, 17900),
                ("DEMO-CANAL-LOC-2", "Texana Especial", 1, 21900),
                ("DEMO-CANAL-LLV-1", "Whopper", 1, 18900),
            ]
            for number, name, qty, price in lines:
                cur.execute(
                    """
                    INSERT INTO venta_loyverse_linea (
                      receipt_number, item_name, quantity, price, id_seleccionable
                    )
                    SELECT %s, %s, %s, %s, s.id_seleccionable
                    FROM seleccionable s
                    WHERE lower(s.nombre) = lower(%s)
                    LIMIT 1
                    """,
                    (number, name, qty, price, name),
                )
            cur.execute(
                "SELECT count(*) FROM venta_loyverse WHERE receipt_number LIKE 'DEMO-CANAL-%'"
            )
            n = int(cur.fetchone()[0])
        conn.commit()
    return {"status": "ok", "demo_recibos": n}


def _turno_from_dt(dt: datetime) -> str:
    hour = dt.astimezone(timezone.utc).hour if dt.tzinfo else dt.hour
    # Aprox. Pasto UTC-5: 8–15 mañana/tarde local → UTC 13–20
    if 13 <= hour < 20:
        return "tarde"
    if 11 <= hour < 13:
        return "mañana"
    return "noche"


async def fetch_receipts(
    settings: Settings,
    *,
    created_at_min: str | None = None,
    limit: int = 250,
) -> dict[str, Any]:
    if not settings.loyverse_token:
        return {"status": "skipped", "reason": "LOYVERSE_TOKEN pendiente", "receipts": []}
    headers = {"Authorization": f"Bearer {settings.loyverse_token}"}
    params: dict[str, Any] = {"limit": min(limit, 250)}
    if settings.loyverse_store_id:
        params["store_id"] = settings.loyverse_store_id
    if created_at_min:
        params["created_at_min"] = created_at_min

    receipts: list[dict[str, Any]] = []
    cursor: str | None = None
    async with httpx.AsyncClient(timeout=60.0) as client:
        while True:
            q = dict(params)
            if cursor:
                q["cursor"] = cursor
            r = await client.get(f"{LOYVERSE_BASE}/receipts", headers=headers, params=q)
            if not r.is_success:
                return {
                    "status": "error",
                    "http": r.status_code,
                    "body": r.text[:400],
                    "receipts": receipts,
                }
            data = r.json() or {}
            batch = data.get("receipts") or []
            receipts.extend(batch)
            cursor = data.get("cursor")
            if not cursor or not batch:
                break
            if len(receipts) >= 1000:
                break
    return {"status": "ok", "receipts": receipts}


async def sync_receipts_and_stock(
    settings: Settings,
    *,
    actor_sub: str | None = None,
    days_back: int = 30,
) -> dict[str, Any]:
    """
    HU-009: lee recibos Loyverse → Neon (venta_loyverse) y descuenta ficha.
    Idempotente por receipt_number. Nombres de plato = item_name del POS.
    """
    if not settings.loyverse_token:
        return {"status": "skipped", "reason": "LOYVERSE_TOKEN pendiente"}

    # Primero alinea catálogo (nombres POS = menú)
    catalog = await sync_catalog(settings)

    since = (datetime.now(timezone.utc) - timedelta(days=days_back)).strftime(
        "%Y-%m-%dT%H:%M:%S.000Z"
    )
    fetched = await fetch_receipts(settings, created_at_min=since)
    if fetched.get("status") != "ok":
        return {**fetched, "catalog": catalog}

    imported = 0
    skipped = 0
    stock_ok = 0
    omitidos_por_pedido_app = 0
    avisos_sin_ficha: list[str] = []
    errores: list[str] = []
    insumo_ids: list[int] = []

    with get_conn() as conn:
        with conn.cursor() as cur:
            for receipt in fetched["receipts"]:
                rtype = (receipt.get("receipt_type") or "SALE").upper()
                number = str(receipt.get("receipt_number") or "").strip()
                if not number:
                    skipped += 1
                    continue

                # RNF-21 - VOID/REFUND: reponer stock del recibo original (nunca borrar)
                if rtype in ("VOID", "REFUND", "CANCEL", "CANCELLED"):
                    ref = (
                        str(
                            receipt.get("cancelled_receipt_number")
                            or receipt.get("refund_for")
                            or receipt.get("original_receipt_number")
                            or number
                        ).strip()
                        or number
                    )
                    cur.execute(
                        """
                        select coalesce(stock_descontado, false)
                        from venta_loyverse where receipt_number = %s
                        """,
                        (ref,),
                    )
                    vrow = cur.fetchone()
                    if not vrow or not bool(vrow[0]):
                        skipped += 1
                        continue
                    cur.execute(
                        """
                        select id_movimiento, id_insumo, cantidad::float, item_name, turno
                        from movimiento_stock
                        where receipt_number = %s
                          and tipo = 'salida_loyverse'
                          and not exists (
                            select 1 from movimiento_stock r
                            where r.id_movimiento_origen = movimiento_stock.id_movimiento
                          )
                        """,
                        (ref,),
                    )
                    salidas = cur.fetchall()
                    if not salidas:
                        skipped += 1
                        continue
                    for mid, id_insumo, qty, item_name, turno in salidas:
                        reponer_insumo(
                            cur,
                            int(id_insumo),
                            float(qty),
                            tipo="entrada_loyverse_void",
                            actor_sub=actor_sub,
                            receipt_number=ref,
                            item_name=item_name,
                            turno=turno,
                            nota=f"Loyverse {rtype} de {ref}",
                            id_movimiento_origen=int(mid),
                        )
                        insumo_ids.append(int(id_insumo))
                        stock_ok += 1
                    cur.execute(
                        """
                        update venta_loyverse
                        set stock_descontado = false
                        where receipt_number = %s
                        """,
                        (ref,),
                    )
                    imported += 1
                    continue

                if rtype not in ("SALE", ""):
                    skipped += 1
                    continue
                cur.execute(
                    "select stock_descontado from venta_loyverse where receipt_number = %s",
                    (number,),
                )
                existing = cur.fetchone()
                if existing:
                    skipped += 1
                    continue

                created_raw = (
                    receipt.get("receipt_date")
                    or receipt.get("created_at")
                    or datetime.now(timezone.utc).isoformat()
                )
                try:
                    created_dt = datetime.fromisoformat(
                        str(created_raw).replace("Z", "+00:00")
                    )
                except ValueError:
                    created_dt = datetime.now(timezone.utc)
                canal = _canal_from_receipt(receipt)
                total = float(receipt.get("total_money") or 0)
                note = receipt.get("note")
                # RNF-31 - no duplicar descuento si el pedido de la app ya bajó stock
                id_pedido_link = None
                skip_stock = False
                note_s = str(note or "").strip()
                cur.execute(
                    """
                    select id_pedido, numero_pedido
                    from pedido
                    where coalesce(stock_descontado, false) = true
                      and estado not in ('anulado', 'cancelado')
                      and (
                        loyverse_receipt_number = %s
                        or (
                          %s <> ''
                          and position(lower(numero_pedido) in lower(%s)) > 0
                        )
                      )
                    order by id_pedido desc
                    limit 1
                    """,
                    (number, note_s, note_s),
                )
                prow = cur.fetchone()
                if prow:
                    id_pedido_link = prow[0]
                    skip_stock = True
                    omitidos_por_pedido_app += 1
                    avisos_sin_ficha.append(
                        f"Recibo {number}: stock ya descontado por pedido app "
                        f"{prow[1]} — se importa la venta sin volver a bajar inventario."
                    )
                cur.execute(
                    """
                    insert into venta_loyverse (
                      receipt_number, store_id, receipt_date, total_money,
                      canal, note, stock_descontado, id_pedido
                    ) values (%s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        number,
                        receipt.get("store_id") or settings.loyverse_store_id,
                        created_dt,
                        total,
                        canal,
                        note,
                        skip_stock,
                        id_pedido_link,
                    ),
                )
                if id_pedido_link:
                    cur.execute(
                        """
                        update pedido
                        set loyverse_receipt_number = coalesce(loyverse_receipt_number, %s)
                        where id_pedido = %s
                        """,
                        (number, id_pedido_link),
                    )
                line_items = receipt.get("line_items") or []
                for li in line_items:
                    item_id = li.get("item_id")
                    variant_id = li.get("variant_id")
                    item_name = (li.get("item_name") or "").strip() or "Ítem"
                    qty = float(li.get("quantity") or 0)
                    price = float(li.get("price") or 0)
                    id_sel = None
                    if item_id:
                        cur.execute(
                            """
                            select id_seleccionable from seleccionable
                            where loyverse_item_id = %s
                            limit 1
                            """,
                            (item_id,),
                        )
                        row = cur.fetchone()
                        if row:
                            id_sel = row[0]
                    if id_sel is None:
                        cur.execute(
                            """
                            select id_seleccionable from seleccionable
                            where lower(nombre) = lower(%s)
                            limit 1
                            """,
                            (item_name,),
                        )
                        row = cur.fetchone()
                        if row:
                            id_sel = row[0]
                    cur.execute(
                        """
                        insert into venta_loyverse_linea (
                          receipt_number, item_id, variant_id, item_name,
                          quantity, price, id_seleccionable
                        ) values (%s, %s, %s, %s, %s, %s, %s)
                        """,
                        (number, item_id, variant_id, item_name, qty, price, id_sel),
                    )

                    # Descuento por ficha (HU-009) — omitir si ya bajó la app (RNF-31)
                    if skip_stock:
                        continue
                    if qty <= 0 or not id_sel:
                        if qty > 0 and not id_sel:
                            avisos_sin_ficha.append(
                                f"Recibo {number}: «{item_name}» sin ficha/mapeo. "
                                "No se descontó el inventario de ese plato."
                            )
                        continue
                    cur.execute(
                        """
                        select i.id_insumo, i.nombre, dr.cantidad_receta::float, i.unidad
                        from producto p
                        join detalle_receta dr on dr.id_producto = p.id_producto
                        join insumo i on i.id_insumo = dr.id_insumo
                        where p.id_seleccionable = %s
                        """,
                        (id_sel,),
                    )
                    recetas = cur.fetchall()
                    if not recetas:
                        avisos_sin_ficha.append(
                            "Esta venta tiene un plato sin ficha. "
                            f"No se descontó el inventario de ese plato. («{item_name}», recibo {number})"
                        )
                        continue
                    turno = _turno_from_dt(created_dt)
                    for id_insumo, nom_i, cant_r, unidad in recetas:
                        salida = qty * float(cant_r)
                        if salida <= 0:
                            continue
                        descontar_insumo_peps(
                            cur,
                            int(id_insumo),
                            salida,
                            tipo="salida_loyverse",
                            actor_sub=actor_sub,
                            receipt_number=number,
                            item_name=item_name,
                            turno=turno,
                            nota=(
                                f"Loyverse {number} - {item_name} ×{qty} "
                                f"→ −{salida} {unidad} ({nom_i})"
                            ),
                        )
                        insumo_ids.append(int(id_insumo))
                        stock_ok += 1

                if not skip_stock:
                    cur.execute(
                        """
                        update venta_loyverse set stock_descontado = true
                        where receipt_number = %s
                        """,
                        (number,),
                    )
                imported += 1

            cur.execute(
                """
                insert into loyverse_sync_estado (id, ultima_sync_en, ultimo_resultado, recibos_importados, errores)
                values (1, now(), %s, %s, %s)
                on conflict (id) do update set
                  ultima_sync_en = excluded.ultima_sync_en,
                  ultimo_resultado = excluded.ultimo_resultado,
                  recibos_importados = loyverse_sync_estado.recibos_importados + excluded.recibos_importados,
                  errores = excluded.errores
                """,
                (
                    f"ok import={imported} skip={skipped} stock_mov={stock_ok}",
                    imported,
                    "; ".join(avisos_sin_ficha[:8] + errores[:5]) or None,
                ),
            )
        conn.commit()

    loy_push: list[dict[str, Any]] = []
    if insumo_ids:
        loy_push = await sync_insumos_stock_batch(settings, insumo_ids)

    return {
        "status": "ok",
        "catalog": catalog,
        "recibos_leidos": len(fetched["receipts"]),
        "importados": imported,
        "omitidos": skipped,
        "omitidos_por_pedido_app": omitidos_por_pedido_app,
        "movimientos_stock": stock_ok,
        "avisos_sin_ficha": avisos_sin_ficha[:20],
        "loyverse_inventory_sync": loy_push[:20],
        "mensaje": (
            f"Se importaron {imported} venta(s) de Loyverse. "
            f"{stock_ok} movimiento(s) de inventario"
            + (
                f"; {omitidos_por_pedido_app} sin descontar (ya bajó la app)."
                if omitidos_por_pedido_app
                else "."
            )
            if imported
            else "No hay ventas nuevas en Loyverse para este periodo."
        ),
    }


async def push_catalog(settings: Settings) -> dict[str, Any]:
    """Empuja a Loyverse los seleccionables locales (crea o actualiza)."""
    if not settings.loyverse_token:
        return {"status": "skipped", "reason": "LOYVERSE_TOKEN pendiente"}

    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                select id_seleccionable, nombre, precio::float, descripcion,
                       categoria, loyverse_item_id, loyverse_variant_id
                from seleccionable
                order by id_seleccionable
                """
            )
            rows = cur.fetchall()

    pushed = 0
    errors: list[dict[str, Any]] = []
    for row in rows:
        sid, nombre, precio, desc, cat, loy_id, loy_var = row
        result = await push_item_to_loyverse(
            settings,
            nombre=nombre,
            precio=float(precio),
            descripcion=desc,
            categoria=cat,
            loyverse_item_id=loy_id,
            loyverse_variant_id=loy_var,
        )
        if result.get("status") != "ok":
            errors.append({"id_seleccionable": sid, **result})
            continue
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    update seleccionable
                    set loyverse_item_id = %s, loyverse_variant_id = %s
                    where id_seleccionable = %s
                    """,
                    (
                        result["loyverse_item_id"],
                        result.get("loyverse_variant_id"),
                        sid,
                    ),
                )
            conn.commit()
        pushed += 1

    return {
        "status": "ok" if not errors else "partial",
        "pushed": pushed,
        "total": len(rows),
        "errors": errors[:10],
    }
