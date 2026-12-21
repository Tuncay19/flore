import os
import secrets
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt

# Production-da sabit və kifayət qədər uzun gizli açar olmadan tətbiq açılmır.
# Development rejimində təsadüfi proses-açarı köhnə sabit fallback-dən daha
# təhlükəsizdir; backend yenidən başladıqda development tokenləri etibarsız olur.
SECRET_KEY = os.getenv("SECRET_KEY")
if SECRET_KEY == "bura-en-azi-32-simvolluq-tesadufi-gizli-metn-yaz":
    SECRET_KEY = None
if not SECRET_KEY:
    if os.getenv("APP_ENV", "development").lower() in {"production", "prod"}:
        raise RuntimeError("Production üçün SECRET_KEY mühit dəyişəni məcburidir")
    SECRET_KEY = secrets.token_urlsafe(48)
if len(SECRET_KEY) < 32:
    raise RuntimeError("SECRET_KEY ən azı 32 simvol olmalıdır")
ALGORITHM = "HS256"
TOKEN_EXPIRE_MINUTES = 60 * 24  # 1 gün


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode(), password_hash.encode())
    except ValueError:
        return False


def create_access_token(user_id: int, version: int = 0) -> str:
    payload = {
        "sub": str(user_id),
        "version": version,
        "exp": datetime.now(timezone.utc) + timedelta(minutes=TOKEN_EXPIRE_MINUTES),
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def decode_access_token(token: str) -> tuple[int, int] | None:
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return int(payload["sub"]), int(payload.get("version", 0))
    except (jwt.PyJWTError, KeyError, ValueError, TypeError):
        return None
