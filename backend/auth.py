"""AniForge secure authentication, PBKDF2-SHA256 hashing, session tokens & owner RBAC."""
import hashlib
import hmac
import secrets
import time
from . import config, db


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 120_000)
    return f"pbkdf2_sha256$120000${salt.hex()}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        algo, iters, salt_hex, dk_hex = stored_hash.split("$")
        if algo != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), int(iters))
        return hmac.compare_digest(dk.hex(), dk_hex)
    except Exception:
        return False


def ensure_owner_account() -> dict:
    existing = db.query_one("SELECT id, email, name, role FROM users WHERE email = ?", (config.OWNER_EMAIL,))
    if existing:
        if existing["role"] != "owner":
            db.execute("UPDATE users SET role = 'owner' WHERE id = ?", (existing["id"],))
            existing["role"] = "owner"
        return existing
    uid = db.execute(
        "INSERT INTO users (email, name, password_hash, role, is_active, max_jobs_per_day, created_at) VALUES (?, ?, ?, 'owner', 1, 9999, ?)",
        (config.OWNER_EMAIL, config.OWNER_NAME, hash_password(config.OWNER_PASSWORD), time.time()),
    )
    return {"id": uid, "email": config.OWNER_EMAIL, "name": config.OWNER_NAME, "role": "owner"}


def create_session(user_id: int, ttl_seconds: int = 86400 * 14) -> str:
    token = secrets.token_urlsafe(32)
    now = time.time()
    db.execute(
        "INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
        (token, user_id, now, now + ttl_seconds),
    )
    return token


def revoke_session(token: str) -> None:
    db.execute("DELETE FROM sessions WHERE token = ?", (token,))


def get_user_by_token(token: str | None) -> dict | None:
    if not token:
        return None
    row = db.query_one(
        """
        SELECT u.id, u.email, u.name, u.role, u.is_active, u.max_jobs_per_day, s.expires_at
        FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token = ?
        """,
        (token,),
    )
    if not row:
        return None
    if row["expires_at"] < time.time() or not row["is_active"]:
        revoke_session(token)
        return None
    row.pop("expires_at", None)
    return row
