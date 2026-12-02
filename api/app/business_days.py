"""Días hábiles Colombia (lun–vie). RNF-30 · plazo 15 días hábiles."""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone


def add_business_days(start: date, days: int) -> date:
    """Suma `days` días hábiles (lun–vie). No contempla festivos nacionales."""
    if days <= 0:
        return start
    cur = start
    left = days
    while left > 0:
        cur += timedelta(days=1)
        if cur.weekday() < 5:  # 0=lun … 4=vie
            left -= 1
    return cur


def business_days_between(a: date, b: date) -> int:
    """Días hábiles estrictamente posteriores a `a` hasta `b` inclusive."""
    if b <= a:
        return 0
    n = 0
    cur = a
    while cur < b:
        cur += timedelta(days=1)
        if cur.weekday() < 5:
            n += 1
    return n


def today_bogota() -> date:
    return (datetime.now(timezone.utc) - timedelta(hours=5)).date()
