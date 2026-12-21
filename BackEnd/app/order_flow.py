"""Sifarişin mümkün mərhələləri. Keçidlər rol üzrə serverdə məhdudlaşdırılır."""
from fastapi import HTTPException
from sqlalchemy import update
from sqlalchemy.orm import Session

from . import loyalty, models

TRANSITIONS = {
    "request": ("new", "confirmed", "preparing", "cancelled"),
    "new": ("confirmed", "preparing", "cancelled"),
    "confirmed": ("preparing", "completed", "cancelled"),
    "preparing": ("delivering", "cancelled"),
    "delivering": ("delivered", "cancelled"),
    "delivered": ("completed", "refunded"),
    "completed": ("refunded",),
}
COMPANY_STEPS = {"preparing", "delivering", "delivered"}
CANCELLABLE = {"request", "new"}


def allowed(current: str, *, company: bool = False) -> list[str]:
    return [s for s in TRANSITIONS.get(current, ()) if not company or s in COMPANY_STEPS]


def change_status(db: Session, order: models.Order, target: str) -> None:
    if target not in allowed(order.status):
        raise HTTPException(409, "Sifarişi bu mərhələyə keçirmək mümkün deyil.")
    changed = db.execute(
        update(models.Order)
        .where(models.Order.id == order.id, models.Order.status == order.status)
        .values(status=target)
    )
    if changed.rowcount != 1:
        db.rollback()
        raise HTTPException(409, "Sifariş artıq yenilənib. Siyahını yeniləyin.")
    if order.user_id:
        user = db.get(models.User, order.user_id)
        if user:
            loyalty.sync_level(db, user, "Sifarişin vəziyyəti yeniləndi")
    db.commit()
    db.refresh(order)
