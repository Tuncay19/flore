import base64
import binascii
import re
import uuid
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from .. import loyalty, models, order_flow, schemas
from ..database import get_db
from ..deps import require_company
from ..security import hash_password

router = APIRouter(prefix="/companies", tags=["companies"])

UPLOADS_ROOT = Path(__file__).resolve().parent.parent.parent / "uploads"
# Şirkət sənədləri: yalnız admin görə bilər (/admin/companies/{id}/document), açıq ünvanla verilmir
UPLOAD_DIR = UPLOADS_ROOT / "company_docs"
# Məhsul şəkilləri: mağazada hamıya göstərilir (main.py bu qovluğu /uploads/product-images kimi açır)
PRODUCT_IMG_DIR = UPLOADS_ROOT / "product_images"
PRODUCT_IMG_URL = "/uploads/product-images"
MAX_IMG_BYTES = 4 * 1024 * 1024
IMG_TYPES = {
    "image/jpeg": (".jpg", b"\xff\xd8\xff"),
    "image/png": (".png", b"\x89PNG"),
    "image/webp": (".webp", b"RIFF"),
}
MAX_DOC_BYTES = 3 * 1024 * 1024
# mime -> (uzantı, faylın ilk baytları)
DOC_TYPES = {
    "application/pdf": (".pdf", b"%PDF"),
    "image/jpeg": (".jpg", b"\xff\xd8\xff"),
    "image/png": (".png", b"\x89PNG"),
}


def save_document(data_url: str) -> str:
    """data URL-i yoxlayıb diskə yazır, fayl adını qaytarır."""
    m = re.match(r"^data:([\w/+.-]+);base64,(.+)$", data_url, re.DOTALL)
    if not m or m.group(1) not in DOC_TYPES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Sənəd PDF, JPG və ya PNG olmalıdır")
    ext, magic = DOC_TYPES[m.group(1)]
    try:
        raw = base64.b64decode(m.group(2), validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Sənəd oxuna bilmədi")
    if len(raw) > MAX_DOC_BYTES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Sənədin ölçüsü 3 MB-dan çox olmamalıdır")
    if not raw.startswith(magic):  # faylın real tipi göstərilən tiplə uyğun gəlməlidir
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Sənədin formatı yanlışdır")
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4().hex}{ext}"
    (UPLOAD_DIR / filename).write_bytes(raw)
    return filename


def save_product_image(data_url: str) -> str:
    """Məhsul şəklini (data URL) diskə yazır, saytda açılan ünvanı qaytarır."""
    m = re.match(r"^data:([\w/+.-]+);base64,(.+)$", data_url, re.DOTALL)
    if not m or m.group(1) not in IMG_TYPES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Şəkil JPG, PNG və ya WEBP olmalıdır")
    ext, magic = IMG_TYPES[m.group(1)]
    try:
        raw = base64.b64decode(m.group(2), validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Şəkil oxuna bilmədi")
    if len(raw) > MAX_IMG_BYTES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Şəklin ölçüsü 4 MB-dan çox olmamalıdır")
    if not raw.startswith(magic):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Şəklin formatı yanlışdır")
    PRODUCT_IMG_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4().hex}{ext}"
    (PRODUCT_IMG_DIR / filename).write_bytes(raw)
    return f"{PRODUCT_IMG_URL}/{filename}"


def delete_product_image(web_path: str | None) -> None:
    if web_path and web_path.startswith(PRODUCT_IMG_URL + "/"):
        (PRODUCT_IMG_DIR / web_path.rsplit("/", 1)[-1]).unlink(missing_ok=True)


def delete_product_cascade(db: Session, product: models.Product) -> None:
    """Məhsulu silir. Sevimlilər və səbətdən çıxarılır; keçmiş sifarişlərdə ad və qiymət qalır,
    yalnız product_id boşaldılır. commit etmir."""
    db.execute(delete(models.Favorite).where(models.Favorite.product_id == product.id))
    db.execute(delete(models.CartItem).where(models.CartItem.product_id == product.id))
    db.execute(
        update(models.OrderItem).where(models.OrderItem.product_id == product.id).values(product_id=None)
    )
    delete_product_image(product.image_url)
    db.delete(product)
    db.flush()


def product_out(p: models.Product) -> schemas.CompanyProductOut:
    return schemas.CompanyProductOut(
        id=p.id, name=p.name, price=p.price, description=p.description, image=p.image_url
    )


def delete_company_account(db: Session, company: models.Company) -> None:
    """Şirkəti tam silir: məhsulları, hesabı (User), əlaqəli qeydləri və yüklənmiş sənədi.

    commit etmir. Sifarişlər silinmir (satış tarixçəsi qalsın), yalnız user_id boşaldılır.
    Admin hesabı heç vaxt silinmir.
    """
    user = db.get(models.User, company.user_id)
    document = UPLOAD_DIR / company.document_path

    for product in db.scalars(select(models.Product).where(models.Product.company_id == company.id)).all():
        delete_product_cascade(db, product)
    db.execute(update(models.OrderItem).where(models.OrderItem.company_id == company.id).values(company_id=None))
    db.delete(company)
    db.flush()

    if user is not None and user.role == "company" and not user.is_admin:
        db.execute(update(models.Order).where(models.Order.user_id == user.id).values(user_id=None))
        db.execute(delete(models.Favorite).where(models.Favorite.user_id == user.id))
        db.execute(delete(models.CartItem).where(models.CartItem.user_id == user.id))
        db.execute(delete(models.LoyaltyEvent).where(models.LoyaltyEvent.user_id == user.id))
        db.execute(delete(models.PasswordReset).where(models.PasswordReset.user_id == user.id))
        db.delete(user)
    db.flush()

    document.unlink(missing_ok=True)


def purge_rejected(db: Session) -> None:
    """Rədd olunmuş müraciətlər saxlanılmır. Köhnə versiyadan qalanlar açılışda təmizlənir."""
    rejected = db.scalars(select(models.Company).where(models.Company.status == "rejected")).all()
    for company in rejected:
        delete_company_account(db, company)
    if rejected:
        db.commit()


def company_out(c: models.Company) -> schemas.CompanyOut:
    return schemas.CompanyOut(
        id=c.id,
        name=c.name,
        email=c.user.email,
        phone=c.phone,
        address=c.address,
        sector=c.sector,
        status=c.status,
        document_name=c.document_name,
        created_at=c.created_at,
        reviewed_at=c.reviewed_at,
    )


@router.post("/register", response_model=schemas.MessageOut, status_code=status.HTTP_201_CREATED)
def register_company(data: schemas.CompanyRegisterIn, db: Session = Depends(get_db)):
    """Şirkət müraciəti. Hesab yaranır, amma admin təsdiq edənə qədər daxil olmaq olmaz."""
    email = data.email.lower()
    if db.scalar(select(models.User).where(models.User.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Bu e-poçt artıq qeydiyyatdan keçib")

    try:
        filename = save_document(data.document_data)
    except OSError as error:
        raise HTTPException(503, "Sənədi saxlamaq mümkün olmadı. Bir az sonra yenidən cəhd edin.") from error
    try:
        user = models.User(
            full_name=data.company_name.strip(),
            email=email,
            phone=data.phone.strip(),
            address=data.address.strip(),
            password_hash=hash_password(data.password),
            role="company",
            loyalty_level=loyalty.DEFAULT_LEVEL,
        )
        db.add(user)
        db.flush()
        db.add(
            models.Company(
                user_id=user.id,
                name=data.company_name.strip(),
                phone=data.phone.strip(),
                address=data.address.strip(),
                sector=data.sector,
                document_name=data.document_name.strip(),
                document_path=filename,
            )
        )
        db.commit()
    except Exception as error:
        db.rollback()
        (UPLOAD_DIR / filename).unlink(missing_ok=True)
        if isinstance(error, IntegrityError) and db.scalar(select(models.User.id).where(models.User.email == email)):
            raise HTTPException(409, "Bu e-poçt artıq qeydiyyatdan keçib") from error
        raise
    return schemas.MessageOut(message="Müraciətiniz qəbul edildi. Admin təsdiqindən sonra daxil ola bilərsiniz.")


@router.get("/me", response_model=schemas.CompanyOut)
def my_company(company: models.Company = Depends(require_company)):
    return company_out(company)


# ---------------- Şirkətin məhsulları ----------------
# Məhsul mağazanın öz "products" cədvəlinə yazılır: buna görə saytda avtomatik görünür və
# səbət, sifariş, sevimlilər onunla da işləyir.
def _own_product(db: Session, company: models.Company, product_id: int) -> models.Product:
    product = db.scalar(
        select(models.Product).where(
            models.Product.id == product_id, models.Product.company_id == company.id
        )
    )
    if product is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Məhsul tapılmadı")
    return product


@router.get("/me/products", response_model=list[schemas.CompanyProductOut])
def list_products(company: models.Company = Depends(require_company), db: Session = Depends(get_db)):
    stmt = select(models.Product).where(models.Product.company_id == company.id)
    return [product_out(p) for p in db.scalars(stmt.order_by(models.Product.id)).all()]


@router.post("/me/products", response_model=schemas.CompanyProductOut, status_code=201)
def create_product(
    data: schemas.CompanyProductIn,
    company: models.Company = Depends(require_company),
    db: Session = Depends(get_db),
):
    image_path = save_product_image(data.image) if data.image and data.image.startswith("data:") else None
    try:
        product = models.Product(
            name=data.name.strip(),
            description=data.description.strip(),
            price=round(data.price, 2),
            category=company.sector,
            image_url=image_path,
            stock=100,
            company_id=company.id,
        )
        db.add(product)
        db.commit()
    except Exception:
        db.rollback()
        delete_product_image(image_path)
        raise
    db.refresh(product)
    return product_out(product)


@router.put("/me/products/{product_id}", response_model=schemas.CompanyProductOut)
def update_product(
    product_id: int,
    data: schemas.CompanyProductIn,
    company: models.Company = Depends(require_company),
    db: Session = Depends(get_db),
):
    """Yeni şəkil (data URL) göndərilibsə köhnəsi əvəz olunur; göndərilməyibsə köhnə şəkil qalır."""
    product = _own_product(db, company, product_id)
    old_image = product.image_url
    if data.image and data.image.startswith("data:"):
        product.image_url = save_product_image(data.image)
    product.name = data.name.strip()
    product.price = round(data.price, 2)
    product.description = data.description.strip()
    db.commit()
    if product.image_url != old_image:
        delete_product_image(old_image)
    db.refresh(product)
    return product_out(product)


@router.delete("/me/products/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_product(
    product_id: int,
    company: models.Company = Depends(require_company),
    db: Session = Depends(get_db),
):
    delete_product_cascade(db, _own_product(db, company, product_id))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------- Şirkətin sifarişləri ----------------
def _company_order_out(order: models.Order, company: models.Company) -> schemas.CompanyOrderOut:
    mine = [item for item in order.items if item.company_id == company.id]
    steps = order_flow.allowed(order.status, company=True) if len(mine) == len(order.items) else []
    return schemas.CompanyOrderOut(
        allowed_statuses=steps,
        id=order.id,
        created_at=order.created_at,
        status=order.status,
        customer_name=order.customer_name,
        phone=order.phone,
        address=order.address,
        receiver_name=order.receiver_name,
        receiver_phone=order.receiver_phone,
        payment_method=order.payment_method,
        delivery_date=order.delivery_date,
        delivery_slot=order.delivery_slot,
        note=order.note if len(mine) == len(order.items) else None,
        card_style=order.card_style if len(mine) == len(order.items) else None,
        bouquet=order.bouquet if len(mine) == len(order.items) else None,
        items=[schemas.OrderItemOut.model_validate(i, from_attributes=True) for i in mine],
        my_total=round(sum(i.unit_price * i.quantity for i in mine), 2),
        # Sifarişdə başqa məhsullar da varsa (saytın gülləri, başqa şirkət), statusu admin idarə edir
        can_update_status=bool(steps),
    )


@router.get("/me/orders", response_model=list[schemas.CompanyOrderOut])
def my_company_orders(
    company: models.Company = Depends(require_company),
    db: Session = Depends(get_db),
    before_id: Annotated[int | None, Query(gt=0)] = None,
    limit: Annotated[int, Query(ge=1, le=300)] = 300,
):
    """Şirkətin məhsullarını ehtiva edən sifarişlər (yalnız şirkətin öz sətirləri göstərilir)."""
    stmt = (
        select(models.Order)
        .where(models.Order.items.any(models.OrderItem.company_id == company.id))
        .options(selectinload(models.Order.items), selectinload(models.Order.bouquet))
        .order_by(models.Order.id.desc())
        .limit(limit)
    )
    if before_id is not None:
        stmt = stmt.where(models.Order.id < before_id)
    orders = list(db.scalars(stmt).unique().all())
    return [_company_order_out(o, company) for o in orders]


# Ləğv və ya geri qaytarılmış sifariş satış sayılmır (admin panelindəki gəlirlə eyni məntiq)
NOT_SOLD = ("cancelled", "refunded")


@router.get("/me/stats", response_model=schemas.CompanyStatsOut)
def my_company_stats(company: models.Company = Depends(require_company), db: Session = Depends(get_db)):
    """Gəlir, ən çox satılan məhsul və satış tarixçəsi. Gəlir endirimdən əvvəlki qiymətlə hesablanır."""
    rows = db.execute(
        select(models.Order, models.OrderItem)
        .join(models.OrderItem, models.OrderItem.order_id == models.Order.id)
        .where(models.OrderItem.company_id == company.id, models.Order.status.not_in(NOT_SOLD))
        .order_by(models.Order.id.desc(), models.OrderItem.id)
    ).all()

    by_product: dict[int | str, dict] = {}
    sales: list[schemas.SaleOut] = []
    for order, item in rows:
        if order.status not in loyalty.FULFILLED:
            continue
        line = round(item.unit_price * item.quantity, 2)
        row = by_product.setdefault(item.product_id or item.name, {"name": item.name, "quantity": 0, "revenue": 0.0})
        row["quantity"] += item.quantity
        row["revenue"] += line
        sales.append(
            schemas.SaleOut(
                order_id=order.id, created_at=order.created_at, status=order.status, name=item.name,
                quantity=item.quantity, unit_price=item.unit_price, line_total=line,
            )
        )

    # Say bərabərdirsə, daha çox gəlir gətirən seçilir
    top = max(by_product.values(), key=lambda r: (r["quantity"], r["revenue"]), default=None)
    return schemas.CompanyStatsOut(
        revenue_total=round(sum(s.line_total for s in sales), 2),
        sold_quantity=sum(s.quantity for s in sales),
        orders_total=len({order.id for order, _ in rows}),
        top_product=schemas.TopProductOut(**{**top, "revenue": round(top["revenue"], 2)}) if top else None,
        sales=sales[:200],
    )


@router.patch("/me/orders/{order_id}", response_model=schemas.CompanyOrderOut)
def update_company_order(
    order_id: int,
    data: schemas.CompanyOrderStatusIn,
    company: models.Company = Depends(require_company),
    db: Session = Depends(get_db),
):
    """Şirkət yalnız TAMAMİLƏ öz məhsullarından ibarət sifarişin statusunu dəyişə bilər."""
    order = db.scalar(
        select(models.Order).options(selectinload(models.Order.items), selectinload(models.Order.bouquet)).where(models.Order.id == order_id)
    )
    if order is None or not any(i.company_id == company.id for i in order.items):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Sifariş tapılmadı")
    if any(i.company_id != company.id for i in order.items):
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, "Bu sifarişdə başqa məhsullar da var, statusu admin dəyişir"
        )
    if order.status == "cancelled":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Ləğv edilmiş sifarişin statusu dəyişdirilmir")

    order_flow.change_status(db, order, data.status)
    return _company_order_out(order, company)
