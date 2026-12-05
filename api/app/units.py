"""
RNF-22 - Unidades de medida canónicas y conversiones.

Cadena: entrada → stock → receta → producción / merma / venta.
Se trabaja en la unidad del insumo; si el operador ingresa otra unidad
compatible (g↔kg, ml↔L), se convierte antes de persistir.
"""

from __future__ import annotations

from fastapi import HTTPException

# Factor hacia unidad canónica del grupo (kg, L, und)
_TO_BASE: dict[str, tuple[str, float]] = {
    "kg": ("kg", 1.0),
    "g": ("kg", 0.001),
    "gramos": ("kg", 0.001),
    "gramo": ("kg", 0.001),
    "l": ("L", 1.0),
    "lt": ("L", 1.0),
    "litro": ("L", 1.0),
    "litros": ("L", 1.0),
    "ml": ("L", 0.001),
    "mililitros": ("L", 0.001),
    "und": ("und", 1.0),
    "u": ("und", 1.0),
    "unidad": ("und", 1.0),
    "unidades": ("und", 1.0),
}

CANONICAL = ("kg", "g", "L", "ml", "und")


def normalize_unit(raw: str | None) -> str:
    u = (raw or "").strip()
    if not u:
        return "und"
    key = u.lower().replace(" ", "")
    # preservar L mayúscula canónica
    if key in ("l", "lt", "litro", "litros"):
        return "L"
    if key in _TO_BASE:
        # devolver forma corta preferida
        base, factor = _TO_BASE[key]
        if base == "kg" and factor == 0.001:
            return "g"
        if base == "L" and factor == 0.001:
            return "ml"
        if base == "und":
            return "und"
        return base
    return u  # unidad libre desconocida: se deja tal cual


def _parts(unit: str) -> tuple[str, float]:
    key = (unit or "").strip().lower().replace(" ", "")
    if key not in _TO_BASE:
        raise HTTPException(
            400,
            f"No se puede convertir la unidad «{unit}». "
            "Use kg, g, L, ml o und (mismas familias).",
        )
    return _TO_BASE[key]


def same_family(a: str | None, b: str | None) -> bool:
    try:
        return _parts(normalize_unit(a))[0] == _parts(normalize_unit(b))[0]
    except HTTPException:
        na = normalize_unit(a).lower()
        nb = normalize_unit(b).lower()
        return na == nb


def convert(cantidad: float, desde: str | None, hacia: str | None) -> float:
    """Convierte `cantidad` de `desde` a `hacia`. Misma unidad → identidad."""
    d = normalize_unit(desde)
    h = normalize_unit(hacia)
    if abs(float(cantidad)) < 1e-12:
        return 0.0
    if d.lower() == h.lower():
        return float(cantidad)
    base_d, f_d = _parts(d)
    base_h, f_h = _parts(h)
    if base_d != base_h:
        raise HTTPException(
            400,
            f"No se puede pasar de {d} a {h}: son familias distintas "
            f"({base_d} vs {base_h}).",
        )
    # cantidad_en_base = cantidad * f_d ; resultado = base / f_h
    return float(cantidad) * f_d / f_h


def to_insumo_unit(
    cantidad: float,
    unidad_ingresada: str | None,
    unidad_insumo: str | None,
) -> tuple[float, str]:
    """
    Devuelve (cantidad_en_unidad_insumo, unidad_insumo_normalizada).
    Si la unidad ingresada es vacía, asume la del insumo.
    """
    destino = normalize_unit(unidad_insumo or "und")
    origen = normalize_unit(unidad_ingresada or destino)
    if origen.lower() == destino.lower():
        return float(cantidad), destino
    return convert(cantidad, origen, destino), destino
