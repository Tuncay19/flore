import logging
import os
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from . import loyalty, models, schemas
from .database import Base, SessionLocal, engine, get_db
from .deps import get_current_user
from .migrate import ensure_columns
from .routers import admin, cart, catalog, companies, favorites, loyalty as loyalty_router, orders
from .security import create_access_token, hash_password, verify_password
from .seed import seed_admin, seed_loyalty_tiers, seed_products

# Yeni cədvəllər (favorites, orders ...) burada avtomatik yaranır.
Base.metadata.create_all(bind=engine)
ensure_columns(engine)  # köhnə bazaya yeni sütunlar (users.loyalty_level, orders.discount_percent ...)
with SessionLocal() as _db:
    seed_products(_db)
    seed_loyalty_tiers(_db)
    seed_admin(_db)  # .env-də ADMIN_EMAIL/ADMIN_PASSWORD varsa
    companies.purge_rejected(_db)  # köhnə "rədd edilib" qeydləri silinir

app = FastAPI(title="Gül Mağazası API")

# DİQQƏT: bu middleware CORS-dan ƏVVƏL əlavə olunmalıdır (CORS onu əhatə etməlidir).
# Gözlənilməz xəta olanda cavab CORS başlıqları ilə qayıdır; yoxsa brauzer xətanı
# "serverə qoşulmaq olmur" kimi göstərir və əsl səbəb gizlənir. Tam xəta terminalda yazılır.
@app.middleware("http")
async def catch_unhandled_errors(request, call_next):
    try:
        return await call_next(request)
    except Exception:
        logging.getLogger("uvicorn.error").exception("Xəta: %s %s", request.method, request.url.path)
        return JSONResponse({"detail": "Serverdə xəta baş verdi. Backend terminalına baxın."}, status_code=500)


# Frontend-in ünvanını bura əlavə et (React/Vite: 5173, CRA/Next: 3000)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:5173",
        "http://127.0.0.1:5500",
        "http://localhost:5500",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(favorites.router)
app.include_router(orders.router)
app.include_router(cart.router)
app.include_router(companies.router)
app.include_router(catalog.router)
app.include_router(admin.router)
app.include_router(loyalty_router.router)

# Şirkət məhsullarının şəkilləri (yalnız bu qovluq açıqdır, şirkət sənədləri yox)
companies.PRODUCT_IMG_DIR.mkdir(parents=True, exist_ok=True)
app.mount(companies.PRODUCT_IMG_URL, StaticFiles(directory=companies.PRODUCT_IMG_DIR), name="product-images")


# ---------------------------- AUTH ----------------------------

def _ensure_can_login(db: Session, user: models.User) -> None:
    """Şirkət hesabı yalnız admin təsdiqindən sonra daxil ola bilər (adi və Google girişində eyni)."""
    if user.role != "company":
        return
    company = db.scalar(select(models.Company).where(models.Company.user_id == user.id))
    if company is None or company.status == "pending":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Müraciətiniz hələ admin tərəfindən təsdiqlənməyib")
    if company.status == "rejected":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Müraciətiniz rədd edilib")


@app.post("/auth/register", response_model=schemas.TokenOut, status_code=201)
def register(data: schemas.RegisterIn, db: Session = Depends(get_db)):
    email = data.email.lower()
    if db.scalar(select(models.User).where(models.User.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Bu e-poçt artıq qeydiyyatdan keçib")

    user = models.User(
        full_name=data.full_name.strip(),
        email=email,
        phone=data.phone,
        password_hash=hash_password(data.password),
        loyalty_level=loyalty.DEFAULT_LEVEL,  # qeydiyyatdan sonra SILVER (2%)
    )
    db.add(user)
    db.flush()
    loyalty.record_registration(db, user)
    db.commit()
    db.refresh(user)
    return schemas.TokenOut(access_token=create_access_token(user.id), user=user)


@app.post("/auth/login", response_model=schemas.TokenOut)
def login(data: schemas.LoginIn, db: Session = Depends(get_db)):
    user = db.scalar(select(models.User).where(models.User.email == data.email.lower()))
    # Eyni mesaj: e-poçtun olub-olmadığını bildirmirik.
    # Google hesabının parolu olmur (password_hash boşdur) - o da eyni xəta verir.
    if not user or not user.password_hash or not verify_password(data.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "E-poçt və ya parol yanlışdır")
    _ensure_can_login(db, user)
    return schemas.TokenOut(access_token=create_access_token(user.id), user=user)


@app.post("/auth/google", response_model=schemas.TokenOut)
def google_login(data: schemas.GoogleLoginIn, db: Session = Depends(get_db)):
    client_id = os.getenv("GOOGLE_CLIENT_ID")
    if not client_id:
        raise HTTPException(
            status.HTTP_500_INTERNAL_SERVER_ERROR,
            "GOOGLE_CLIENT_ID təyin olunmayıb (.env faylına bax)",
        )

    # Google-un imzaladığı tokeni yoxlayırıq (saxta token keçmir)
    try:
        info = google_id_token.verify_oauth2_token(
            data.credential, google_requests.Request(), client_id
        )
    except ValueError as exc:
        # Səbəb backend terminalında görünsün (məs. "wrong audience" = Client ID-lər fərqlidir)
        print("Google token xətası:", exc)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Google tokeni yanlışdır")

    if not info.get("email_verified"):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Google e-poçtu təsdiqlənməyib")

    google_id = info["sub"]
    email = info["email"].lower()

    user = db.scalar(select(models.User).where(models.User.google_id == google_id))
    if not user:
        # Eyni e-poçtla əvvəl adi qeydiyyat olubsa, hesabı Google ilə əlaqələndiririk
        user = db.scalar(select(models.User).where(models.User.email == email))
        if user:
            user.google_id = google_id
        else:
            user = models.User(
                full_name=info.get("name") or email.split("@")[0],
                email=email,
                google_id=google_id,
                loyalty_level=loyalty.DEFAULT_LEVEL,
            )
            db.add(user)
            db.flush()
            loyalty.record_registration(db, user)
        db.commit()
        db.refresh(user)

    _ensure_can_login(db, user)
    return schemas.TokenOut(access_token=create_access_token(user.id), user=user)


@app.get("/auth/me", response_model=schemas.UserOut)
def me(current_user: models.User = Depends(get_current_user)):
    return current_user


@app.patch("/auth/me", response_model=schemas.UserOut)
def update_me(
    data: schemas.ProfileUpdate,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Şəxsi kabinet: yalnız göndərilən sahələr yenilənir. Boş sətir telefon/ünvanı silir."""
    changes = data.model_dump(exclude_unset=True)
    if "full_name" in changes and changes["full_name"] is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Ad boş ola bilməz")
    for field, value in changes.items():
        if isinstance(value, str):
            value = value.strip()
            if field != "full_name" and not value:
                value = None  # boş sətir = sahəni sil
        setattr(current_user, field, value)
    db.commit()
    db.refresh(current_user)
    return current_user


# -------------------------- PRODUCTS --------------------------

@app.get("/products", response_model=list[schemas.ProductOut])
def list_products(
    q: str | None = Query(default=None, description="Axtarış sözü (ad və təsvirdə)"),
    category: str | None = None,
    min_price: float | None = Query(default=None, ge=0),
    max_price: float | None = Query(default=None, ge=0),
    sort: Literal["price_asc", "price_desc", "name"] | None = None,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    stmt = select(models.Product)
    if q and q.strip():
        like = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(models.Product.name.ilike(like), models.Product.description.ilike(like))
        )
    if category:
        stmt = stmt.where(models.Product.category == category)
    if min_price is not None:
        stmt = stmt.where(models.Product.price >= min_price)
    if max_price is not None:
        stmt = stmt.where(models.Product.price <= max_price)

    ordering = {
        "price_asc": models.Product.price.asc(),
        "price_desc": models.Product.price.desc(),
        "name": models.Product.name.asc(),
    }.get(sort, models.Product.id.asc())
    stmt = stmt.order_by(ordering).limit(limit).offset(offset)
    return db.scalars(stmt).all()


@app.get("/products/{product_id}", response_model=schemas.ProductOut)
def get_product(product_id: int, db: Session = Depends(get_db)):
    product = db.get(models.Product, product_id)
    if not product:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Məhsul tapılmadı")
    return product
