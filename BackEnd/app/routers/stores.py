from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models
from ..database import get_db
from ..deps import require_admin
from ..store import HOUSE_STORE_NAME

# Hamıya açıq: kataloq məhsulları mağaza adı ilə
router = APIRouter(prefix="/catalog", tags=["catalog"])
# Yalnız admin: məhsulun mağazasını dəyişmək
admin_router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_admin)])


class StoreProductOut(BaseModel):
    id: int
    name: str
    price: float
    description: str
    image: str | None
    store_name: str
    company_id: int | None
    is_house: bool  # True = saytın öz mağazası (Ağ çiçəyim)


class ProductStoreIn(BaseModel):
    # Məcburi sahədir, amma null ola bilər: null = məhsulu saytın öz mağazasına (Ağ çiçəyim) qaytar
    company_id: int | None


def _out(product: models.Product, company: models.Company | None) -> StoreProductOut:
    return StoreProductOut(
        id=product.id,
        name=product.name,
        price=product.price,
        description=product.description or "",
        image=product.image_url,
        store_name=company.name if company is not None else HOUSE_STORE_NAME,
        company_id=company.id if company is not None else None,
        is_house=company is None,
    )


def _rows(db: Session):
    return db.execute(
        select(models.Product, models.Company)
        .outerjoin(models.Company, models.Company.id == models.Product.company_id)
        .order_by(models.Product.id)
    ).all()


@router.get("/products", response_model=list[StoreProductOut])
def catalog_products(db: Session = Depends(get_db)):
    """Saytın öz məhsulları (Ağ çiçəyim) və təsdiqlənmiş şirkətlərin məhsulları, mağaza adı ilə."""
    return [_out(p, c) for p, c in _rows(db) if p.is_listed and (c is None or c.status == "approved")]


@admin_router.get("/products", response_model=list[StoreProductOut])
def admin_products(db: Session = Depends(get_db)):
    """Bütün məhsullar və hansı mağazaya aid olduqları (təsdiqlənməmiş şirkətlərinki də)."""
    return [_out(p, c) for p, c in _rows(db)]


@admin_router.patch("/products/{product_id}/store", response_model=StoreProductOut)
def assign_store(product_id: int, data: ProductStoreIn, db: Session = Depends(get_db)):
    """Məhsulu bir mağazaya aid edir: company_id = şirkətin id-si, null = Ağ çiçəyim."""
    product = db.get(models.Product, product_id)
    if product is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Məhsul tapılmadı")

    company = None
    if data.company_id is not None:
        company = db.get(models.Company, data.company_id)
        if company is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Şirkət tapılmadı")
        if company.status != "approved":
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Məhsul yalnız təsdiqlənmiş şirkətə aid edilə bilər")

    product.company_id = company.id if company is not None else None
    db.commit()
    db.refresh(product)
    return _out(product, company)
