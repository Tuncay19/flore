"""Endirim yalnız çatdırılmış və ya tamamlanmış sifarişlərin gül məbləğinə əsaslanır."""
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import models

DEFAULT_LEVEL = "silver"
FULFILLED = ("delivered", "completed")


def get_tiers(db: Session) -> list[models.LoyaltyTier]:
    """Pillələr, hədd artımı ilə (SILVER -> DIAMOND)."""
    return list(db.scalars(select(models.LoyaltyTier).order_by(models.LoyaltyTier.min_spent)).all())


def get_tier(db: Session, code: str | None) -> models.LoyaltyTier | None:
    return db.get(models.LoyaltyTier, code or DEFAULT_LEVEL)


def completed_minor(db: Session, user_id: int) -> int:
    return int(db.scalar(
        select(func.coalesce(func.sum(models.Order.subtotal_minor), 0)).where(
            models.Order.user_id == user_id, models.Order.status.in_(FULFILLED)
        )
    ) or 0)


def total_spent(db: Session, user_id: int) -> float:
    return completed_minor(db, user_id) / 100


def level_for_spent(tiers: list[models.LoyaltyTier], spent: float) -> models.LoyaltyTier:
    """Məbləğə uyğun ən yüksək pillə. Pillələr min_spent üzrə sıralanmış olmalıdır."""
    result = tiers[0]
    for tier in tiers:
        if spent >= tier.min_spent:
            result = tier
    return result


def sync_level(db: Session, user: models.User, reason: str) -> bool:
    """Statusu yenidən hesablayır; dəyişibsə user-i yeniləyir və loyalty_events-ə yazır.

    commit etmir - çağıran tərəf öz tranzaksiyasında commit edir.
    """
    tiers = get_tiers(db)
    if not tiers:
        return False
    new_tier = level_for_spent(tiers, total_spent(db, user.id))
    if new_tier.code == user.loyalty_level:
        return False
    db.add(
        models.LoyaltyEvent(
            user_id=user.id,
            previous_level=user.loyalty_level,
            new_level=new_tier.code,
            reason=reason,
        )
    )
    user.loyalty_level = new_tier.code
    return True


def record_registration(db: Session, user: models.User) -> None:
    """Yeni istifadəçiyə SILVER verildiyini tarixçəyə yazır (user artıq flush olunmalıdır: id lazımdır)."""
    db.add(
        models.LoyaltyEvent(
            user_id=user.id, previous_level=None, new_level=user.loyalty_level, reason="registration"
        )
    )


def calc_discount(subtotal: float, percent: int) -> float:
    return (round(subtotal * 100) * percent // 100) / 100
