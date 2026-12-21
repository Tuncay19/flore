from datetime import datetime, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from .. import loyalty, models, schemas
from ..database import get_db
from ..deps import require_admin
from .companies import UPLOAD_DIR, company_out, delete_company_account

# Bu router-dəki bütün endpoint-lər yalnız admin üçündür
router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_admin)])

MIME_BY_EXT = {".pdf": "application/pdf", ".jpg": "image/jpeg", ".png": "image/png"}


@router.get("/stats", response_model=schemas.AdminStatsOut)
def stats(db: Session = Depends(get_db)):
    by_status = dict(
        db.execute(
            select(models.Company.status, func.count(models.Company.id)).group_by(models.Company.status)
        ).all()
    )
    revenue = db.scalar(
        select(func.coalesce(func.sum(models.Order.total), 0.0)).where(models.Order.status != "cancelled")
    )
    return schemas.AdminStatsOut(
        companies_total=by_status.get("approved", 0),  # "Bütün şirkətlər" = yalnız təsdiqlənmişlər
        companies_pending=by_status.get("pending", 0),
        companies_approved=by_status.get("approved", 0),
        companies_rejected=by_status.get("rejected", 0),
        users_total=db.scalar(select(func.count(models.User.id)).where(models.User.role == "user")) or 0,
        orders_total=db.scalar(select(func.count(models.Order.id))) or 0,
        revenue_total=round(float(revenue or 0.0), 2),
    )


@router.get("/companies", response_model=list[schemas.CompanyOut])
def list_companies(
    status_filter: Literal["pending", "approved", "rejected"] | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
):
    stmt = select(models.Company).options(selectinload(models.Company.user))
    if status_filter:
        stmt = stmt.where(models.Company.status == status_filter)
    return [company_out(c) for c in db.scalars(stmt.order_by(models.Company.id.desc())).all()]


@router.patch("/companies/{company_id}", response_model=schemas.CompanyOut)
def review_company(company_id: int, data: schemas.CompanyStatusIn, db: Session = Depends(get_db)):
    """Müraciəti təsdiqləyir. Rədd edəndə şirkət və hesabı bazadan SİLİNİR
    (cavabda silinən qeydin məlumatı status="rejected" ilə qaytarılır).
    """
    company = db.get(models.Company, company_id)
    if company is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Şirkət tapılmadı")

    if data.status == "rejected":
        snapshot = company_out(company).model_copy(update={"status": "rejected"})
        delete_company_account(db, company)
        db.commit()
        return snapshot

    company.status = "approved"
    company.reviewed_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(company)
    return company_out(company)


@router.get("/companies/{company_id}/document")
def company_document(company_id: int, db: Session = Depends(get_db)):
    """Şirkətin yüklədiyi sənəd (yalnız admin)."""
    company = db.get(models.Company, company_id)
    path = UPLOAD_DIR / company.document_path if company else None
    if path is None or not path.is_file():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Sənəd tapılmadı")
    return FileResponse(path, media_type=MIME_BY_EXT.get(path.suffix, "application/octet-stream"))


@router.get("/users", response_model=list[schemas.AdminUserOut])
def list_users(db: Session = Depends(get_db)):
    users = db.scalars(select(models.User).order_by(models.User.id.desc()).limit(500)).all()
    return [
        schemas.AdminUserOut(
            id=u.id,
            full_name=u.full_name,
            email=u.email,
            role="admin" if u.is_admin else u.role,
            loyalty_level=u.loyalty_level,
            created_at=u.created_at,
        )
        for u in users
    ]


@router.get("/orders", response_model=list[schemas.AdminOrderOut])
def list_orders(
    db: Session = Depends(get_db),
    before_id: Annotated[int | None, Query(gt=0)] = None,
    limit: Annotated[int, Query(ge=1, le=300)] = 300,
):
    stmt = (
        select(models.Order)
        .options(selectinload(models.Order.items), selectinload(models.Order.bouquet))
        .order_by(models.Order.id.desc())
        .limit(limit)
    )
    if before_id is not None:
        stmt = stmt.where(models.Order.id < before_id)
    return [schemas.AdminOrderOut.model_validate(o, from_attributes=True) for o in db.scalars(stmt).all()]


@router.patch("/orders/{order_id}", response_model=schemas.AdminOrderOut)
def update_order_status(order_id: int, data: schemas.OrderStatusIn, db: Session = Depends(get_db)):
    """Sifarişin statusunu dəyişir (yeni, hazırlanır, yoldadır, çatdırılıb, ləğv edilib)."""
    order = db.scalar(
        select(models.Order).options(selectinload(models.Order.items), selectinload(models.Order.bouquet)).where(models.Order.id == order_id)
    )
    if order is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Sifariş tapılmadı")

    cancel_changed = (order.status == "cancelled") != (data.status == "cancelled")
    order.status = data.status
    db.flush()

    # Ləğv olunmuş sifariş ümumi alışa sayılmır; ləğv ediləndə/geri qaytarılanda status yenidən hesablanır
    if cancel_changed and order.user_id:
        user = db.get(models.User, order.user_id)
        if user is not None:
            loyalty.sync_level(db, user, f"order-status:{order.id}")

    db.commit()
    db.refresh(order)
    return schemas.AdminOrderOut.model_validate(order, from_attributes=True)
