import json
import logging
import os
from collections import defaultdict, deque
from time import monotonic
from typing import Literal
from urllib import error as urlerror
from urllib import request as urlrequest

from fastapi import Depends, FastAPI, HTTPException, Query, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from sqlalchemy import func, inspect, or_, select, text
from sqlalchemy.orm import Session

from . import models, schemas
from .bouquet import build_plan, build_preview_prompt, refine_plan
from .database import Base, SessionLocal, engine, get_db
from .deps import get_current_user, get_optional_user
from .pricing import CATALOG, CATALOG_BY_ID, LOYALTY_LEVELS, calculate_quote, loyalty_for, next_loyalty_level
from .migrate import ensure_columns
from .routers import admin, cart, catalog as catalog_router, companies, favorites, orders, stores
from .security import create_access_token, hash_password, verify_password
from .seed import seed_admin, seed_loyalty_tiers, seed_products

def _add_missing_columns() -> None:
    """Non-destructive SQLite/Postgres-friendly upgrade for existing local data.

    `create_all()` creates tables but never appends model columns. The project
    does not use Alembic yet, so this small idempotent step keeps existing
    development databases usable without dropping orders or accounts.
    """
    upgrades = {
        "users": {
            "country_code": "VARCHAR(8)",
            "birth_date": "VARCHAR(10)",
            "address": "VARCHAR(255)",
            "loyalty_level": "VARCHAR(20) NOT NULL DEFAULT 'silver'",
            "role": "VARCHAR(20) NOT NULL DEFAULT 'user'",
        },
        "products": {
            "company_id": "INTEGER REFERENCES companies(id)",
        },
        "orders": {
            "delivery_zone": "VARCHAR(20)",
            "delivery_date": "VARCHAR(10)",
            "delivery_slot": "VARCHAR(40)",
            "note": "TEXT",
            "card_style": "VARCHAR(20)",
            "subtotal_minor": "INTEGER NOT NULL DEFAULT 0",
            "delivery_minor": "INTEGER NOT NULL DEFAULT 0",
            "discount_minor": "INTEGER NOT NULL DEFAULT 0",
            "total_minor": "INTEGER NOT NULL DEFAULT 0",
            "loyalty_level": "VARCHAR(20)",
            "discount_percent": "INTEGER NOT NULL DEFAULT 0",
            "bouquet_plan_id": "VARCHAR(36)",
        },
        "order_items": {
            "selected_color": "VARCHAR(20)",
        },
    }
    inspector = inspect(engine)
    with engine.begin() as connection:
        for table, columns in upgrades.items():
            if table not in inspector.get_table_names():
                continue
            present = {column["name"] for column in inspector.get_columns(table)}
            for name, definition in columns.items():
                if name not in present:
                    connection.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {definition}"))


Base.metadata.create_all(bind=engine)
_add_missing_columns()
ensure_columns(engine)
with SessionLocal() as _db:
    seed_products(_db)
    seed_loyalty_tiers(_db)
    seed_admin(_db)
    companies.purge_rejected(_db)

app = FastAPI(title="Florè API")
@app.middleware("http")
async def catch_unhandled_errors(request, call_next):
    try:
        return await call_next(request)
    except Exception:
        logging.getLogger("uvicorn.error").exception("Xəta: %s %s", request.method, request.url.path)
        return JSONResponse({"detail": "Serverdə xəta baş verdi. Backend terminalına baxın."}, status_code=500)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000", "http://localhost:5173", "http://localhost:5174",
        "http://localhost:5175", "http://localhost:5176", "http://localhost:5177",
        "http://127.0.0.1:5173", "http://127.0.0.1:5174", "http://127.0.0.1:5175",
        "http://127.0.0.1:5176", "http://127.0.0.1:5177", "http://127.0.0.1:5500",
        "http://localhost:5500",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Latest upstream routes remain valid; the premium flow below extends rather
# than replaces them.
app.include_router(favorites.router)
app.include_router(orders.router)
app.include_router(cart.router)
app.include_router(companies.router)
app.include_router(catalog_router.router)
app.include_router(stores.router)
app.include_router(stores.admin_router)
app.include_router(admin.router)

companies.PRODUCT_IMG_DIR.mkdir(parents=True, exist_ok=True)
app.mount(companies.PRODUCT_IMG_URL, StaticFiles(directory=companies.PRODUCT_IMG_DIR), name="product-images")

_assistant_requests: dict[str, deque[float]] = defaultdict(deque)
_bouquet_requests: dict[str, deque[float]] = defaultdict(deque)


def _check_assistant_rate_limit(request: Request) -> None:
    address = request.client.host if request.client else "unknown"
    bucket = _assistant_requests[address]
    now = monotonic()
    while bucket and now - bucket[0] > 60:
        bucket.popleft()
    if len(bucket) >= 12:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Çox sorğu göndərildi. Bir az sonra yenidən cəhd edin.")
    bucket.append(now)


def _check_bouquet_rate_limit(request: Request) -> None:
    """Limit plan/preview operations without exposing a provider key to the client."""
    address = request.client.host if request.client else "unknown"
    bucket = _bouquet_requests[address]
    now = monotonic()
    while bucket and now - bucket[0] > 60:
        bucket.popleft()
    if len(bucket) >= 8:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Buket studiyası üçün çox sorğu göndərildi. Bir az sonra yenidən cəhd edin.")
    bucket.append(now)


def _normalise_bouquet_items(lines: list[schemas.BouquetItemIn]) -> list[dict[str, object]]:
    quantities: dict[int, int] = {}
    for line in lines:
        if line.product_id not in CATALOG_BY_ID:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Seçilən güllərdən biri kataloqda tapılmadı.")
        quantities[line.product_id] = quantities.get(line.product_id, 0) + line.quantity
    if any(quantity > 99 for quantity in quantities.values()):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Bir gül üçün maksimum miqdar 99-dur.")
    return [
        {"product_id": item.id, "name": item.name, "quantity": quantities[item.id]}
        for item in CATALOG if item.id in quantities
    ]


def _serialise_bouquet_plan(plan: models.BouquetPlan) -> dict[str, object]:
    return {
        "id": plan.id,
        "items": json.loads(plan.items_json),
        "plan": json.loads(plan.plan_json),
        "style": plan.style,
        "shape": plan.shape,
        "wrapping": plan.wrapping,
        "color_tone": plan.color_tone,
        "ribbon_color": plan.ribbon_color,
        "latest_instruction": plan.latest_instruction,
        "preview_url": plan.preview_url,
        "provider_status": plan.provider_status,
        "created_at": plan.created_at,
        "updated_at": plan.updated_at,
    }


def _bouquet_snapshot(plan: models.BouquetPlan) -> dict[str, object]:
    return {
        "items": json.loads(plan.items_json),
        "plan": json.loads(plan.plan_json),
        "style": plan.style,
        "shape": plan.shape,
        "wrapping": plan.wrapping,
        "color_tone": plan.color_tone,
        "ribbon_color": plan.ribbon_color,
        "latest_instruction": plan.latest_instruction,
        "preview_url": plan.preview_url,
        "provider_status": plan.provider_status,
    }


def _record_bouquet_version(db: Session, plan: models.BouquetPlan, reason: str) -> models.BouquetPlanVersion:
    version = models.BouquetPlanVersion(
        plan_id=plan.id,
        snapshot_json=json.dumps(_bouquet_snapshot(plan), ensure_ascii=False),
        reason=reason,
    )
    db.add(version)
    return version


def _serialise_bouquet_version(version: models.BouquetPlanVersion) -> dict[str, object]:
    snapshot = json.loads(version.snapshot_json)
    return {
        "id": version.id,
        "reason": version.reason,
        "created_at": version.created_at,
        "preview_url": snapshot["preview_url"],
        "style": snapshot["style"],
        "shape": snapshot["shape"],
        "wrapping": snapshot["wrapping"],
    }


def _get_bouquet_plan(plan_id: str, current_user: models.User | None, db: Session) -> models.BouquetPlan:
    plan = db.get(models.BouquetPlan, plan_id)
    if not plan:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Buket planı tapılmadı.")
    if plan.user_id and (not current_user or (plan.user_id != current_user.id and not current_user.is_admin)):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Bu buket planına giriş icazəniz yoxdur.")
    return plan


def _completed_spend_minor(user_id: int, db: Session) -> int:
    return int(db.scalar(select(func.coalesce(func.sum(models.Order.subtotal_minor), 0)).where(
        models.Order.user_id == user_id, models.Order.status == "completed"
    )) or 0)


def _company_products(product_ids: list[int], db: Session) -> dict[int, tuple[str, int]]:
    """Təsdiqlənmiş şirkətlərin məhsulları: {id: (ad, qiymət qəpiklə)}. Saytın öz gülləri burada axtarılmır."""
    wanted = {pid for pid in product_ids if pid not in CATALOG_BY_ID}
    if not wanted:
        return {}
    rows = db.scalars(
        select(models.Product)
        .join(models.Company, models.Company.id == models.Product.company_id)
        .where(models.Product.id.in_(wanted), models.Company.status == "approved")
    ).all()
    return {p.id: (p.name, int(round(p.price * 100))) for p in rows}


def _quote(data: schemas.QuoteIn, user: models.User | None, db: Session) -> dict[str, object]:
    try:
        return calculate_quote(
            [(line.product_id, line.quantity) for line in data.items],
            data.delivery_zone,
            spend_minor=_completed_spend_minor(user.id, db) if user else 0,
            registered=bool(user),
            extra_products=_company_products([line.product_id for line in data.items], db),
        )
    except ValueError as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(error)) from error


def _loyalty_event(db: Session, user_id: int, previous: str | None, current: str, reason: str) -> None:
    db.add(models.LoyaltyEvent(user_id=user_id, previous_level=previous, new_level=current, reason=reason))


@app.get("/health")
def health():
    return {"status": "ok"}


# ---------------------------- AUTH ----------------------------

def _ensure_can_login(db: Session, user: models.User) -> None:
    if user.role != "company":
        return
    company = db.scalar(select(models.Company).where(models.Company.user_id == user.id))
    if company is None or company.status == "pending":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Şirkət müraciəti hələ təsdiqlənməyib")
    if company.status == "rejected":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Şirkət müraciəti rədd edilib")

@app.post("/auth/register", response_model=schemas.TokenOut, status_code=201)
def register(data: schemas.RegisterIn, db: Session = Depends(get_db)):
    email = data.email.lower()
    if db.scalar(select(models.User).where(models.User.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Bu e-poçt artıq qeydiyyatdan keçib")
    user = models.User(full_name=data.full_name.strip(), email=email, phone=data.phone, country_code=data.country_code, birth_date=data.birth_date, password_hash=hash_password(data.password))
    db.add(user)
    db.flush()
    _loyalty_event(db, user.id, None, "SILVER", "Qeydiyyat")
    db.commit()
    db.refresh(user)
    return schemas.TokenOut(access_token=create_access_token(user.id), user=user)


@app.post("/auth/login", response_model=schemas.TokenOut)
def login(data: schemas.LoginIn, db: Session = Depends(get_db)):
    user = db.scalar(select(models.User).where(models.User.email == data.email.lower()))
    if not user or not user.password_hash or not verify_password(data.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "E-poçt və ya parol yanlışdır")
    _ensure_can_login(db, user)
    return schemas.TokenOut(access_token=create_access_token(user.id), user=user)


@app.post("/auth/google", response_model=schemas.TokenOut)
def google_login(data: schemas.GoogleLoginIn, db: Session = Depends(get_db)):
    client_id = os.getenv("GOOGLE_CLIENT_ID")
    if not client_id:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Google girişi hələ konfiqurasiya edilməyib")
    try:
        info = google_id_token.verify_oauth2_token(data.credential, google_requests.Request(), client_id)
    except ValueError as error:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Google tokeni yanlışdır") from error
    if not info.get("email_verified"):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Google e-poçtu təsdiqlənməyib")
    google_id, email = info["sub"], info["email"].lower()
    user = db.scalar(select(models.User).where(models.User.google_id == google_id))
    if not user:
        user = db.scalar(select(models.User).where(models.User.email == email))
        if user:
            user.google_id = google_id
        else:
            user = models.User(full_name=info.get("name") or email.split("@")[0], email=email, google_id=google_id)
            db.add(user)
        db.flush()
        _loyalty_event(db, user.id, None, "SILVER", "Google ilə qeydiyyat")
        db.commit()
        db.refresh(user)
    _ensure_can_login(db, user)
    return schemas.TokenOut(access_token=create_access_token(user.id), user=user)


@app.get("/auth/me", response_model=schemas.UserOut)
def me(current_user: models.User = Depends(get_current_user)):
    return current_user


@app.patch("/auth/me", response_model=schemas.UserOut)
def update_me(data: schemas.ProfileUpdate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    for key, value in data.model_dump(exclude_unset=True).items():
        if value is not None:
            setattr(current_user, key, value.strip() if isinstance(value, str) else value)
    db.commit()
    db.refresh(current_user)
    return current_user


# -------------------------- PRODUCTS --------------------------

@app.get("/products", response_model=list[schemas.ProductOut])
def list_products(
    q: str | None = Query(default=None), category: str | None = None,
    min_price: float | None = Query(default=None, ge=0), max_price: float | None = Query(default=None, ge=0),
    sort: Literal["price_asc", "price_desc", "name"] | None = None,
    limit: int = Query(default=20, ge=1, le=100), offset: int = Query(default=0, ge=0), db: Session = Depends(get_db),
):
    stmt = select(models.Product)
    if q and q.strip():
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(models.Product.name.ilike(like), models.Product.description.ilike(like)))
    if category:
        stmt = stmt.where(models.Product.category == category)
    if min_price is not None:
        stmt = stmt.where(models.Product.price >= min_price)
    if max_price is not None:
        stmt = stmt.where(models.Product.price <= max_price)
    ordering = {"price_asc": models.Product.price.asc(), "price_desc": models.Product.price.desc(), "name": models.Product.name.asc()}.get(sort, models.Product.id.asc())
    return db.scalars(stmt.order_by(ordering).limit(limit).offset(offset)).all()


@app.get("/products/{product_id}", response_model=schemas.ProductOut)
def get_product(product_id: int, db: Session = Depends(get_db)):
    product = db.get(models.Product, product_id)
    if not product:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Məhsul tapılmadı")
    return product


# ----------------------- SMART GIFTING -----------------------

@app.get("/catalog", response_model=list[schemas.CatalogItem])
def catalog():
    return [{"id": item.id, "name": item.name, "price_minor": item.price_minor, "moods": list(item.moods)} for item in CATALOG]


@app.post("/assistant/recommend", response_model=schemas.AssistantOut)
def assistant_recommend(data: schemas.AssistantIn, request: Request):
    """Rule-based catalogue helper; no unconfigured external AI is claimed."""
    _check_assistant_rate_limit(request)
    pool = sorted((item for item in CATALOG if not data.mood or data.mood in item.moods), key=lambda item: (item.price_minor, item.id))
    remaining = data.budget * 100
    items: list[dict[str, object]] = []
    for item in pool:
        quantity = min(5, remaining // item.price_minor)
        if quantity:
            items.append({"id": item.id, "name": item.name, "price_minor": item.price_minor, "moods": list(item.moods), "quantity": quantity})
            remaining -= item.price_minor * quantity
        if len(items) == 3:
            break
    return schemas.AssistantOut(provider_status="rule_based", disclaimer="Xarici AI provider hələ konfiqurasiya edilməyib; seçim yalnız təsdiqlənmiş kataloq qiymətləri ilə hesablanır.", total_minor=data.budget * 100 - remaining, items=items)


# ------------------------ AI BOUQUET STUDIO -------------------------

@app.post("/bouquet-plans", response_model=schemas.BouquetPlanOut, status_code=201)
def create_bouquet_plan(
    data: schemas.BouquetPlanIn,
    request: Request,
    current_user: models.User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    _check_bouquet_rate_limit(request)
    items = _normalise_bouquet_items(data.items)
    structured_plan = build_plan(items, data.style, data.shape, data.wrapping, data.color_tone, data.ribbon_color)
    plan = models.BouquetPlan(
        user_id=current_user.id if current_user else None,
        items_json=json.dumps(items, ensure_ascii=False),
        plan_json=json.dumps(structured_plan, ensure_ascii=False),
        style=data.style,
        shape=data.shape,
        wrapping=data.wrapping,
        color_tone=data.color_tone,
        ribbon_color=data.ribbon_color,
        provider_status="configuration_required",
    )
    db.add(plan)
    db.flush()
    _record_bouquet_version(db, plan, "İlkin plan")
    db.commit()
    db.refresh(plan)
    return _serialise_bouquet_plan(plan)


@app.get("/bouquet-plans/{plan_id}", response_model=schemas.BouquetPlanOut)
def get_bouquet_plan(plan_id: str, current_user: models.User | None = Depends(get_optional_user), db: Session = Depends(get_db)):
    return _serialise_bouquet_plan(_get_bouquet_plan(plan_id, current_user, db))


@app.post("/bouquet-plans/{plan_id}/refine", response_model=schemas.BouquetPlanOut)
def refine_bouquet_plan(
    plan_id: str,
    data: schemas.BouquetRefineIn,
    request: Request,
    current_user: models.User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    _check_bouquet_rate_limit(request)
    saved = _get_bouquet_plan(plan_id, current_user, db)
    items = json.loads(saved.items_json)
    _record_bouquet_version(db, saved, "Düzəlişdən əvvəl")
    style, shape, wrapping, tone, ribbon, structured_plan = refine_plan(
        items, saved.style, saved.shape, saved.wrapping, saved.color_tone, saved.ribbon_color, data.instruction.strip(),
    )
    saved.style, saved.shape, saved.wrapping = style, shape, wrapping
    saved.color_tone, saved.ribbon_color = tone, ribbon
    saved.latest_instruction = data.instruction.strip()
    saved.plan_json = json.dumps(structured_plan, ensure_ascii=False)
    # A previous image no longer represents the edited plan.
    saved.preview_url = None
    saved.provider_status = "configuration_required"
    db.commit()
    db.refresh(saved)
    return _serialise_bouquet_plan(saved)


@app.post("/bouquet-plans/{plan_id}/save", response_model=schemas.BouquetPlanVersionOut, status_code=201)
def save_bouquet_plan(
    plan_id: str,
    current_user: models.User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    saved = _get_bouquet_plan(plan_id, current_user, db)
    version = _record_bouquet_version(db, saved, "Əl ilə yadda saxlanılıb")
    db.commit()
    db.refresh(version)
    return _serialise_bouquet_version(version)


@app.get("/bouquet-plans/{plan_id}/versions", response_model=list[schemas.BouquetPlanVersionOut])
def bouquet_plan_versions(plan_id: str, current_user: models.User | None = Depends(get_optional_user), db: Session = Depends(get_db)):
    _get_bouquet_plan(plan_id, current_user, db)
    versions = db.scalars(
        select(models.BouquetPlanVersion)
        .where(models.BouquetPlanVersion.plan_id == plan_id)
        .order_by(models.BouquetPlanVersion.created_at.desc())
        .limit(20)
    ).all()
    return [_serialise_bouquet_version(version) for version in versions]


@app.post("/bouquet-plans/{plan_id}/versions/{version_id}/restore", response_model=schemas.BouquetPlanOut)
def restore_bouquet_plan_version(
    plan_id: str,
    version_id: int,
    current_user: models.User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    saved = _get_bouquet_plan(plan_id, current_user, db)
    version = db.get(models.BouquetPlanVersion, version_id)
    if not version or version.plan_id != saved.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Buket planının bu versiyası tapılmadı.")
    _record_bouquet_version(db, saved, "Geri qaytarmadan əvvəl")
    snapshot = json.loads(version.snapshot_json)
    saved.items_json = json.dumps(snapshot["items"], ensure_ascii=False)
    saved.plan_json = json.dumps(snapshot["plan"], ensure_ascii=False)
    saved.style = snapshot["style"]
    saved.shape = snapshot["shape"]
    saved.wrapping = snapshot["wrapping"]
    saved.color_tone = snapshot["color_tone"]
    saved.ribbon_color = snapshot["ribbon_color"]
    saved.latest_instruction = snapshot["latest_instruction"]
    saved.preview_url = snapshot["preview_url"]
    saved.provider_status = snapshot["provider_status"]
    db.commit()
    db.refresh(saved)
    return _serialise_bouquet_plan(saved)


@app.post("/bouquet-plans/{plan_id}/preview", response_model=schemas.BouquetPreviewOut)
def generate_bouquet_preview(
    plan_id: str,
    request: Request,
    current_user: models.User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    """Run a configured server-side image endpoint; never expose its secret to the browser.

    The configured endpoint must accept {prompt, size} JSON and return image_url,
    url, or data[0].url. Without that explicit server configuration, this endpoint
    returns a truthful setup state rather than a fabricated visual preview.
    """
    _check_bouquet_rate_limit(request)
    saved = _get_bouquet_plan(plan_id, current_user, db)
    provider_url = os.getenv("AI_IMAGE_PROVIDER_URL")
    provider_key = os.getenv("AI_IMAGE_API_KEY")
    if not provider_url or not provider_key:
        saved.preview_url = None
        saved.provider_status = "configuration_required"
        db.commit()
        return schemas.BouquetPreviewOut(
            provider_status="configuration_required",
            preview_url=None,
            message="Vizual preview üçün image-generation provider konfiqurasiyası tələb olunur.",
        )

    items = json.loads(saved.items_json)
    structured_plan = json.loads(saved.plan_json)
    prompt = build_preview_prompt(items, structured_plan, saved.style, saved.shape, saved.wrapping, saved.color_tone, saved.ribbon_color)
    outgoing = urlrequest.Request(
        provider_url,
        data=json.dumps({"prompt": prompt, "size": "1024x1024"}).encode("utf-8"),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {provider_key}"},
        method="POST",
    )
    try:
        with urlrequest.urlopen(outgoing, timeout=25) as response:
            payload = json.loads(response.read().decode("utf-8"))
        image_url = payload.get("image_url") or payload.get("url")
        if not image_url and isinstance(payload.get("data"), list) and payload["data"]:
            image_url = payload["data"][0].get("url")
        if not isinstance(image_url, str) or not image_url.startswith(("https://", "http://")):
            raise ValueError("Provider istifadə oluna bilən şəkil ünvanı qaytarmadı.")
    except (urlerror.URLError, TimeoutError, ValueError, json.JSONDecodeError) as error:
        saved.provider_status = "failed"
        db.commit()
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Vizual preview hazırda yaradıla bilmədi. Bir az sonra yenidən cəhd edin.") from error

    _record_bouquet_version(db, saved, "Preview yenilənmədən əvvəl")
    saved.preview_url = image_url
    saved.provider_status = "generated"
    db.commit()
    return schemas.BouquetPreviewOut(provider_status="generated", preview_url=image_url, message="Vizual preview yeniləndi.")


@app.post("/pricing/quote", response_model=schemas.QuoteOut)
def pricing_quote(data: schemas.QuoteIn, current_user: models.User | None = Depends(get_optional_user), db: Session = Depends(get_db)):
    return _quote(data, current_user, db)


@app.get("/delivery/slots")
def delivery_slots():
    # These are request preferences, not a courier reservation API.
    return {"slots": ["10:00–13:00", "13:00–16:00", "16:00–19:00"], "notice": "Vaxt aralığı sorğu kimi qeydə alınır; yekun uyğunluq əməkdaş tərəfindən təsdiqlənir."}


@app.post("/orders/request", response_model=schemas.OrderRequestOut, status_code=201)
def create_order_request(data: schemas.OrderRequestIn, current_user: models.User | None = Depends(get_optional_user), db: Session = Depends(get_db)):
    quote = _quote(data, current_user, db)
    order = models.Order(
        user_id=current_user.id if current_user else None,
        customer_name=data.contact_name.strip(), phone=data.phone.strip(), address=data.address.strip(),
        receiver_name=data.recipient_name.strip(), receiver_phone=data.phone.strip(), payment_method="cash",
        delivery_zone=data.delivery_zone, delivery_date=data.delivery_date, delivery_slot=data.delivery_slot,
        note=data.note.strip() if data.note else None, card_style=data.card_style,
        subtotal=quote["subtotal_minor"] / 100, discount=quote["discount_minor"] / 100,
        total=quote["total_minor"] / 100, subtotal_minor=quote["subtotal_minor"],
        delivery_minor=quote["delivery_minor"], discount_minor=quote["discount_minor"], total_minor=quote["total_minor"],
        loyalty_level=quote["loyalty_label"], status="request",
    )
    db.add(order)
    db.flush()
    if data.bouquet_plan_id:
        bouquet_plan = _get_bouquet_plan(data.bouquet_plan_id, current_user, db)
        if bouquet_plan.order_id:
            raise HTTPException(status.HTTP_409_CONFLICT, "Bu buket planı artıq başqa sifarişə əlavə olunub.")
        plan_quantities = {item["product_id"]: item["quantity"] for item in json.loads(bouquet_plan.items_json)}
        quoted_quantities = {item["product_id"]: item["quantity"] for item in quote["items"]}
        if plan_quantities != quoted_quantities:
            raise HTTPException(status.HTTP_409_CONFLICT, "Buket planındakı gül siyahısı səbətdəki seçimlə eyni deyil. Studiyada planı yeniləyin.")
        bouquet_plan.order_id = order.id
        order.bouquet_plan_id = bouquet_plan.id
    for line in quote["items"]:
        db.add(models.OrderItem(order_id=order.id, product_id=line["product_id"], name=line["name"], unit_price=line["unit_price_minor"] / 100, quantity=line["quantity"]))
    db.commit()
    db.refresh(order)
    return order


@app.get("/orders/me", response_model=list[schemas.OrderRequestOut])
def my_smart_orders(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(select(models.Order).where(models.Order.user_id == current_user.id).order_by(models.Order.created_at.desc())).all()


@app.get("/admin/bouquet-orders")
def admin_bouquet_orders(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Admin-facing data contract for the future operations panel."""
    if not current_user.is_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Bu əməliyyat yalnız əməkdaşlar üçündür")
    plans = db.scalars(select(models.BouquetPlan).where(models.BouquetPlan.order_id.is_not(None)).order_by(models.BouquetPlan.updated_at.desc())).all()
    return [
        {
            "order_id": plan.order_id,
            "plan_id": plan.id,
            "style": plan.style,
            "shape": plan.shape,
            "wrapping": plan.wrapping,
            "items": json.loads(plan.items_json),
            "preview_url": plan.preview_url,
            "provider_status": plan.provider_status,
        }
        for plan in plans
    ]


@app.patch("/orders/{order_id}/status", response_model=schemas.OrderRequestOut)
def update_order_status(order_id: int, data: schemas.OrderStatusIn, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not current_user.is_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Bu əməliyyat yalnız əməkdaşlar üçündür")
    order = db.get(models.Order, order_id)
    if not order:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Sifariş tapılmadı")
    allowed = {"request": {"confirmed", "cancelled"}, "new": {"confirmed", "cancelled"}, "confirmed": {"completed", "cancelled"}, "completed": {"refunded"}, "cancelled": set(), "refunded": set()}
    if data.status not in allowed.get(order.status, set()):
        raise HTTPException(status.HTTP_409_CONFLICT, "Sifariş statusu bu mərhələyə keçirilə bilməz")
    previous_level = None
    if order.user_id:
        before = loyalty_for(_completed_spend_minor(order.user_id, db), True)
        previous_level = before.label if before else None
    order.status = data.status
    db.flush()
    if order.user_id:
        after = loyalty_for(_completed_spend_minor(order.user_id, db), True)
        if after and previous_level != after.label:
            _loyalty_event(db, order.user_id, previous_level, after.label, "Tamamlanmış sifariş")
    db.commit()
    db.refresh(order)
    return order


@app.get("/loyalty/me", response_model=schemas.LoyaltyOut)
def my_loyalty(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    spend = _completed_spend_minor(current_user.id, db)
    level = loyalty_for(spend, True)
    following = next_loyalty_level(spend, True)
    history = db.scalars(select(models.LoyaltyEvent).where(models.LoyaltyEvent.user_id == current_user.id).order_by(models.LoyaltyEvent.created_at.desc())).all()
    return schemas.LoyaltyOut(level=level.label, discount_percent=level.discount_percent, completed_spend_minor=spend, next_level=following.label if following else None, amount_to_next_minor=following.minimum_minor - spend if following else None, history=history)


@app.get("/recipients", response_model=list[schemas.RecipientOut])
def list_recipients(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(select(models.Recipient).where(models.Recipient.user_id == current_user.id).order_by(models.Recipient.created_at.desc())).all()


@app.post("/recipients", response_model=schemas.RecipientOut, status_code=201)
def create_recipient(data: schemas.RecipientIn, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    recipient = models.Recipient(user_id=current_user.id, **data.model_dump())
    db.add(recipient)
    db.commit()
    db.refresh(recipient)
    return recipient


@app.delete("/recipients/{recipient_id}", status_code=204)
def delete_recipient(recipient_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    recipient = db.get(models.Recipient, recipient_id)
    if not recipient or recipient.user_id != current_user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Alıcı tapılmadı")
    db.delete(recipient)
    db.commit()


@app.get("/occasions", response_model=list[schemas.OccasionOut])
def list_occasions(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(select(models.Occasion).where(models.Occasion.user_id == current_user.id).order_by(models.Occasion.event_date)).all()


@app.post("/occasions", response_model=schemas.OccasionOut, status_code=201)
def create_occasion(data: schemas.OccasionIn, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    occasion = models.Occasion(user_id=current_user.id, **data.model_dump())
    db.add(occasion)
    db.commit()
    db.refresh(occasion)
    return occasion


@app.delete("/occasions/{occasion_id}", status_code=204)
def delete_occasion(occasion_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    occasion = db.get(models.Occasion, occasion_id)
    if not occasion or occasion.user_id != current_user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Tarix tapılmadı")
    db.delete(occasion)
    db.commit()


# ----------------------- EVENT DECOR -------------------------

@app.post("/decor-inquiries", response_model=schemas.DecorInquiryOut, status_code=201)
def create_decor_inquiry(data: schemas.DecorInquiryIn, db: Session = Depends(get_db)):
    inquiry = models.DecorInquiry(**data.model_dump(exclude={"image_keys"}), image_keys=json.dumps(data.image_keys, ensure_ascii=False))
    db.add(inquiry)
    db.commit()
    db.refresh(inquiry)
    return inquiry


@app.get("/loyalty/levels")
def loyalty_levels():
    return [{"name": level.label, "minimum_minor": level.minimum_minor, "discount_percent": level.discount_percent} for level in LOYALTY_LEVELS]
