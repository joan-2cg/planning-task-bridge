import os
import logging
import firebase_admin
from firebase_admin import credentials, firestore
from google.cloud.firestore import Client

logger = logging.getLogger(__name__)

_db: Client | None = None


def init_firestore() -> Client:
    global _db
    if _db is not None:
        return _db

    service_account_path = os.getenv(
        "FIREBASE_SERVICE_ACCOUNT", "firebase-service-account.json"
    )

    if not firebase_admin._apps:
        cred = credentials.Certificate(service_account_path)
        firebase_admin.initialize_app(cred)
        logger.info("🔥 Firebase Admin SDK inicializado.")

    _db = firestore.client()
    logger.info("✅ Cliente Firestore listo.")
    return _db


def get_firestore() -> Client:
    if _db is None:
        return init_firestore()
    return _db
