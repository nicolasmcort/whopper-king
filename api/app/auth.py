from typing import Any, Literal

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient

from .config import Settings, get_settings

_bearer = HTTPBearer(auto_error=False)
_jwk_client: PyJWKClient | None = None

StaffRole = Literal["tecnico", "administrador", "cocinero"]

ADMIN_GROUP = "administrador"
TECNICO_GROUP = "tecnico"
COCINERO_GROUP = "cocinero"

# Equipo del curso → rol efectivo `tecnico` (puede cambiar entre paneles).
TEAM_EMAIL_ALLOWLIST = {
    "juamador@unal.edu.co",
    "frgarciaa@unal.edu.co",
    "kolayap@unal.edu.co",
    "durbanos@unal.edu.co",
    "saherrerav@unal.edu.co",
    "evmunoz@unal.edu.co",
}

# Compat: nombre histórico
ADMIN_EMAIL_ALLOWLIST = TEAM_EMAIL_ALLOWLIST


def _get_jwk_client(settings: Settings) -> PyJWKClient:
    global _jwk_client
    if _jwk_client is None:
        _jwk_client = PyJWKClient(settings.jwks_url)
    return _jwk_client


def verify_cognito_token(token: str, settings: Settings) -> dict[str, Any]:
    if not settings.cognito_user_pool_id or not settings.cognito_client_id:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Cognito no configurado en el API",
        )
    try:
        signing_key = _get_jwk_client(settings).get_signing_key_from_jwt(token)
        return jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256"],
            audience=settings.cognito_client_id,
            issuer=settings.cognito_issuer,
            options={"verify_at_hash": False},
        )
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Token inválido: {exc}",
        ) from exc


async def require_user(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    if creds is None or creds.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authorization Bearer requerido",
        )
    return verify_cognito_token(creds.credentials, settings)


def user_groups(user: dict[str, Any]) -> list[str]:
    raw = user.get("cognito:groups") or user.get("groups") or []
    if isinstance(raw, str):
        return [raw]
    return list(raw)


def user_email(user: dict[str, Any]) -> str:
    return str(user.get("email") or user.get("cognito:username") or "").strip().lower()


def get_staff_role(user: dict[str, Any]) -> StaffRole | None:
    """Prioridad: grupos Cognito > allowlist equipo (= tecnico)."""
    groups = user_groups(user)
    if TECNICO_GROUP in groups:
        return "tecnico"
    if ADMIN_GROUP in groups:
        return "administrador"
    if COCINERO_GROUP in groups:
        return "cocinero"
    if user_email(user) in TEAM_EMAIL_ALLOWLIST:
        return "tecnico"
    return None


def is_staff_user(user: dict[str, Any]) -> bool:
    return get_staff_role(user) is not None


def can_access_admin_panel(user: dict[str, Any]) -> bool:
    role = get_staff_role(user)
    return role in ("tecnico", "administrador")


def can_access_cocina(user: dict[str, Any]) -> bool:
    role = get_staff_role(user)
    return role in ("tecnico", "cocinero", "administrador")


def is_admin_user(user: dict[str, Any]) -> bool:
    """Compat: acceso a rutas de panel admin (admin | tecnico)."""
    return can_access_admin_panel(user)


async def require_staff(user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    if not is_staff_user(user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Se requiere personal del local (técnico, administrador o cocinero)",
        )
    return user


async def require_admin(user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    """Panel admin: grupo administrador/tecnico o allowlist (= tecnico)."""
    if not can_access_admin_panel(user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Se requiere rol administrador o técnico",
        )
    return user


async def require_cocina(user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    """Cocina: cocinero, técnico o administrador."""
    if not can_access_cocina(user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Se requiere acceso a cocina",
        )
    return user


def require_sync_secret(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
    settings: Settings = Depends(get_settings),
) -> None:
    if not settings.sync_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="SYNC_SECRET no configurado",
        )
    if creds is None or creds.credentials != settings.sync_secret:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sync secret inválido",
        )
