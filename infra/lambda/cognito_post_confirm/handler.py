"""PostConfirmation: asigna grupo Cognito `cliente` a todo usuario nuevo."""

from __future__ import annotations

import os

import boto3

GROUP = os.environ.get("DEFAULT_GROUP", "cliente")
POOL_ID = os.environ["COGNITO_USER_POOL_ID"]

_client = boto3.client("cognito-idp")


def handler(event, _context):
    # Solo PostConfirmation / ConfirmForgotPassword no aplica grupos.
    if event.get("triggerSource", "").startswith("PostConfirmation_"):
        username = event["userName"]
        try:
            _client.admin_add_user_to_group(
                UserPoolId=POOL_ID,
                Username=username,
                GroupName=GROUP,
            )
        except _client.exceptions.InvalidParameterException:
            # Usuario federado a veces ya viene con grupo autogenerado; reintento ok.
            pass
        except Exception:
            # No bloquear el login si falla el grupo (el gate admin igual protege).
            raise
    return event
