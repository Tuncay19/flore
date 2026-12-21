"""Şifrə bərpası və mağaza ilə əlaqə."""
import hmac
import logging
import os
import secrets
import smtplib
import ssl
import time
from email.message import EmailMessage
from threading import Lock

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import models, schemas
from ..database import get_db
from ..deps import require_admin
from ..security import SECRET_KEY, hash_password

router = APIRouter()
_limits: dict[tuple[str, str], list[float]] = {}
_guard = Lock()
RESET_LIFETIME = 600
RESET_NOTICE = "Bu e-poçtla şifrəli hesab varsa, bərpa kodu göndəriləcək. Kod 10 dəqiqə qüvvədədir."


def rate_limit(group: str, key: str, maximum: int, *, seconds: int = 900) -> None:
    now = time.monotonic()
    with _guard:
        if len(_limits) > 500:
            expired = [name for name, times in _limits.items() if times[-1] <= now - 900]
            for name in expired:
                del _limits[name]
        recent = [t for t in _limits.get((group, key), []) if t > now - seconds]
        if len(recent) >= maximum:
            message = "Çox sorğu göndərildi. Bir dəqiqə sonra yenidən cəhd edin." if seconds == 60 else (
                "Çox sayda cəhd etdiniz. 15 dəqiqə sonra yenidən yoxlayın."
            )
            raise HTTPException(429, message, headers={"Retry-After": str(seconds)})
        _limits[(group, key)] = recent + [now]


class ResetRequest(BaseModel):
    email: EmailStr


class ResetConfirm(ResetRequest):
    code: str = Field(pattern=r"^[0-9]{8}$")
    password: str = Field(min_length=8, max_length=72)


def mail_config() -> dict:
    config = {key: os.getenv("SMTP_" + key.upper(), "") for key in ("host", "user", "password", "from")}
    security = os.getenv("SMTP_SECURITY", "ssl").lower()
    port = os.getenv("SMTP_PORT", "465" if security == "ssl" else "587")
    if not all(config.values()) or security not in ("ssl", "starttls") or not port.isdecimal() or not 0 < int(port) <= 65535:
        raise HTTPException(503, "Şifrə bərpası üçün poçt xidməti hələ qurulmayıb.")
    return {**config, "port": int(port), "security": security}


def send_code(config: dict, address: str, code: str) -> None:
    message = EmailMessage()
    message["From"] = config["from"]
    message["To"] = address
    message["Subject"] = "Florè hesabınızın bərpası"
    message.set_content(
        f"Florè bərpa kodunuz {code}\nKod 10 dəqiqə qüvvədədir. Kodu heç kimlə paylaşmayın. "
        "Bu sorğunu siz göndərməmisinizsə, məktubu nəzərə almayın."
    )
    context = ssl.create_default_context()
    use_ssl = config["security"] == "ssl"
    client = smtplib.SMTP_SSL if use_ssl else smtplib.SMTP
    try:
        with client(config["host"], config["port"], timeout=10, **({"context": context} if use_ssl else {})) as smtp:
            if not use_ssl:
                smtp.starttls(context=context)
            smtp.login(config["user"], config["password"])
            smtp.send_message(message)
    except (OSError, smtplib.SMTPException):
        logging.getLogger(__name__).error("Bərpa məktubu göndərilmədi. Poçt bağlantısını yoxlayın.")


def _digest(user_id: int, code: str) -> str:
    return hmac.digest(SECRET_KEY.encode(), f"reset:{user_id}:{code}".encode(), "sha256").hex()


@router.post("/auth/forgot-password", response_model=schemas.MessageOut)
def forgot_password(data: ResetRequest, request: Request, tasks: BackgroundTasks, db: Session = Depends(get_db)):
    email = data.email.lower()
    config = mail_config()
    rate_limit("send", request.client.host if request.client else "", 30)
    rate_limit("email", email, 4)
    user = db.scalar(select(models.User).where(models.User.email == email))
    if user and user.password_hash:
        code = f"{secrets.randbelow(100_000_000):08d}"
        reset = models.PasswordReset(
            user_id=user.id, digest=_digest(user.id, code), expires_at=int(time.time()) + RESET_LIFETIME, attempts=0,
        )
        try:
            db.merge(reset)
            db.commit()
        except IntegrityError:
            db.rollback()
        else:
            tasks.add_task(send_code, config, email, code)
    return schemas.MessageOut(message=RESET_NOTICE)


@router.post("/auth/reset-password", response_model=schemas.MessageOut)
def reset_password(data: ResetConfirm, request: Request, db: Session = Depends(get_db)):
    rate_limit("verify", request.client.host if request.client else "", 40)
    if len(data.password.encode()) > 72:
        raise HTTPException(422, "Daha qısa şifrə seçin. Şifrə 72 baytdan çox olmamalıdır.")
    invalid = HTTPException(400, "Kod yanlışdır və ya vaxtı bitib. Yenidən yoxlayın və ya yeni kod istəyin.")
    user = db.scalar(select(models.User).where(models.User.email == data.email.lower()))
    reset = db.get(models.PasswordReset, user.id) if user else None
    if not user or not reset:
        raise invalid
    valid = (
        models.PasswordReset.user_id == user.id,
        models.PasswordReset.digest == reset.digest,
        models.PasswordReset.attempts < 5,
        models.PasswordReset.expires_at > int(time.time()),
    )
    if not hmac.compare_digest(reset.digest, _digest(user.id, data.code)):
        db.execute(update(models.PasswordReset).where(*valid).values(attempts=models.PasswordReset.attempts + 1))
        db.commit()
        raise invalid
    if db.execute(delete(models.PasswordReset).where(*valid)).rowcount != 1:
        db.rollback()
        raise invalid
    user.password_hash = hash_password(data.password)
    user.session_version += 1
    db.commit()
    return schemas.MessageOut(message="Şifrəniz dəyişdirildi. Yeni şifrə ilə daxil olun.")


class ContactIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    name: str = Field(min_length=2, max_length=100)
    phone: str = Field(min_length=5, max_length=30)
    message: str = Field(min_length=3, max_length=800)

    _check_phone = field_validator("phone")(schemas.validate_phone)


@router.post("/contact", response_model=schemas.MessageOut, status_code=201)
def contact(data: ContactIn, request: Request, db: Session = Depends(get_db)):
    rate_limit("contact", request.client.host if request.client else "", 10)
    db.add(models.ContactMessage(**data.model_dump()))
    db.commit()
    return schemas.MessageOut(message="Mesajınız Florè komandasına çatdı.")


@router.get("/admin/messages", dependencies=[Depends(require_admin)])
def messages(db: Session = Depends(get_db)):
    return db.scalars(select(models.ContactMessage).order_by(models.ContactMessage.id.desc())).all()
