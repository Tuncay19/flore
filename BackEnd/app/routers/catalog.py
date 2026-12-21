from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models, schemas
from ..database import get_db

router = APIRouter(prefix="/catalog", tags=["catalog"])


@router.get("/company-products", response_model=list[schemas.CatalogProductOut])
def company_products(db: Session = Depends(get_db)):
    """Təsdiqlənmiş şirkətlərin məhsulları. Mağaza səhifəsi bunu saytın öz gülləri ilə birləşdirir."""
    rows = db.execute(
        select(models.Product, models.Company.name)
        .join(models.Company, models.Company.id == models.Product.company_id)
        .where(models.Company.status == "approved", models.Product.is_listed.is_(True))
        .order_by(models.Product.id)
    ).all()
    return [
        schemas.CatalogProductOut(
            id=p.id,
            name=p.name,
            price=p.price,
            description=p.description,
            image=p.image_url,
            company_name=company_name,
        )
        for p, company_name in rows
    ]
