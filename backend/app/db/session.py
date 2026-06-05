from app.db.firestore import get_firestore, init_firestore
from google.cloud.firestore import Client


def get_db() -> Client:
    return get_firestore()
