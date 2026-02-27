import json
from functools import lru_cache
from pathlib import Path
from typing import Any

import firebase_admin
from firebase_admin import credentials, firestore

from app.core.config import get_settings


def _build_service_account(settings) -> dict[str, Any]:
    if settings.firebase_service_account_json:
        payload = json.loads(settings.firebase_service_account_json)
        payload["private_key"] = str(payload.get("private_key", "")).replace("\\n", "\n")
        return payload

    if settings.firebase_service_account_path:
        content = Path(settings.firebase_service_account_path).read_text(encoding="utf-8-sig")
        payload = json.loads(content)
        payload["private_key"] = str(payload.get("private_key", "")).replace("\\n", "\n")
        return payload

    if settings.firebase_project_id and settings.firebase_client_email and settings.firebase_private_key:
        return {
            "type": "service_account",
            "project_id": settings.firebase_project_id,
            "private_key": settings.firebase_private_key.replace("\\n", "\n"),
            "client_email": settings.firebase_client_email,
            "client_id": settings.firebase_client_id,
            "token_uri": "https://oauth2.googleapis.com/token",
        }

    raise RuntimeError(
        "Firebase credentials are not configured. Set FIREBASE_SERVICE_ACCOUNT_JSON "
        "or FIREBASE_SERVICE_ACCOUNT_PATH (or FIREBASE_PROJECT_ID/FIREBASE_CLIENT_EMAIL/FIREBASE_PRIVATE_KEY)."
    )


@lru_cache
def get_firestore_client() -> firestore.Client:
    settings = get_settings()
    cert_payload = _build_service_account(settings)
    if not firebase_admin._apps:
        cred = credentials.Certificate(cert_payload)
        firebase_admin.initialize_app(cred, {"projectId": cert_payload.get("project_id", settings.firebase_project_id)})
    app = firebase_admin.get_app()
    return firestore.client(app=app)
