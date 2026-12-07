from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import loyalty, models, schemas
from ..database import get_db
from ..deps import get_current_user

router = APIRouter(prefix="/loyalty", tags=["loyalty"])


@router.get("/tiers", response_model=list[schemas.TierOut])
def list_tiers(db: Session = Depends(get_db)):
    """Status cədvəli (SILVER 2% ... DIAMOND 15%). Giriş tələb olunmur: ana səhifədəki bölmə üçündür."""
    return loyalty.get_tiers(db)


@router.get("/me", response_model=schemas.LoyaltyOut)
def my_loyalty(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Şəxsi kabinet: cari status, ümumi alış, növbəti statusa nə qədər qalıb."""
    # Köhnə hesablar/əl ilə dəyişilmiş sifarişlər üçün özünü düzəldir
    if loyalty.sync_level(db, user, "sync"):
        db.commit()
        db.refresh(user)

    p = loyalty.progress(db, user)
    if p.next is None:
        percent = 100
    else:
        span = p.next.min_spent - p.current.min_spent
        percent = int(min(max((p.spent - p.current.min_spent) / span, 0), 1) * 100)

    return schemas.LoyaltyOut(
        level=p.current,
        total_spent=p.spent,
        next_level=p.next,
        remaining_to_next=p.remaining,
        progress_percent=percent,
        tiers=loyalty.get_tiers(db),
    )


@router.get("/me/history", response_model=list[schemas.LoyaltyEventOut])
def my_loyalty_history(
    user: models.User = Depends(get_current_user), db: Session = Depends(get_db)
):
    """Statusun dəyişmə tarixçəsi (ən yenisi birinci)."""
    stmt = (
        select(models.LoyaltyEvent)
        .where(models.LoyaltyEvent.user_id == user.id)
        .order_by(models.LoyaltyEvent.created_at.desc(), models.LoyaltyEvent.id.desc())
    )
    return db.scalars(stmt).all()
