from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from . import models
from .database import get_db
from .security import decode_access_token

bearer = HTTPBearer()
optional_bearer = HTTPBearer(auto_error=False)

_BAD_TOKEN = "Token yanlışdır və ya vaxtı bitib"


def get_current_user(
    creds: HTTPAuthorizationCredentials = Depends(bearer),
    db: Session = Depends(get_db),
) -> models.User:
    user_id = decode_access_token(creds.credentials)
    user = db.get(models.User, user_id) if user_id else None
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, _BAD_TOKEN)
    return user


def get_optional_user(
    creds: HTTPAuthorizationCredentials | None = Depends(optional_bearer),
    db: Session = Depends(get_db),
) -> models.User | None:
    """Token yoxdursa qonaq (None). Token var, amma yanlışdırsa 401: xal səssizcə itməsin."""
    if creds is None:
        return None
    user_id = decode_access_token(creds.credentials)
    user = db.get(models.User, user_id) if user_id else None
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, _BAD_TOKEN)
    return user


def require_admin(user: models.User = Depends(get_current_user)) -> models.User:
    if not (user.is_admin or user.role == "admin"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Bu əməliyyat yalnız admin üçündür")
    return user


def require_company(
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> models.Company:
    """Təsdiqlənmiş şirkət hesabı; şirkət obyektini qaytarır."""
    company = (
        db.query(models.Company).filter(models.Company.user_id == user.id).first()
        if user.role == "company"
        else None
    )
    if company is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Bu əməliyyat yalnız şirkət hesabı üçündür")
    if company.status != "approved":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Şirkət hesabı təsdiqlənməyib")
    return company
