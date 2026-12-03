"""Daimi müştəri (loyalty) məntiqi.

Qaydalar:
  * Qeydiyyatdan sonra istifadəçi SILVER olur (2%).
  * Status ümumi alış məbləğinə görə yüksəlir (loyalty_tiers cədvəlindəki hədlər).
  * Endirim yalnız gül məbləğinə (subtotal) tətbiq olunur.
  * Status yalnız sifariş verildikdən SONRA yüksəlir; cari sifarişə köhnə status endirimi tətbiq olunur.
  * Ləğv olunmuş sifarişlər ümumi məbləğə daxil edilmir.
"""
from dataclasses import dataclass

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import models

DEFAULT_LEVEL = "silver"
CANCELLED = "cancelled"


def get_tiers(db: Session) -> list[models.LoyaltyTier]:
    """Pillələr, hədd artımı ilə (SILVER -> DIAMOND)."""
    return list(db.scalars(select(models.LoyaltyTier).order_by(models.LoyaltyTier.min_spent)).all())


def get_tier(db: Session, code: str | None) -> models.LoyaltyTier | None:
    return db.get(models.LoyaltyTier, code or DEFAULT_LEVEL)


def total_spent(db: Session, user_id: int) -> float:
    """İstifadəçinin ləğv olunmamış sifarişlərinin ödədiyi ümumi məbləğ (endirimdən sonra)."""
    value = db.scalar(
        select(func.coalesce(func.sum(models.Order.total), 0.0)).where(
            models.Order.user_id == user_id, models.Order.status != CANCELLED
        )
    )
    return round(float(value or 0.0), 2)


def level_for_spent(tiers: list[models.LoyaltyTier], spent: float) -> models.LoyaltyTier:
    """Məbləğə uyğun ən yüksək pillə. Pillələr min_spent üzrə sıralanmış olmalıdır."""
    result = tiers[0]
    for tier in tiers:
        if spent >= tier.min_spent:
            result = tier
    return result


def sync_level(db: Session, user: models.User, reason: str) -> bool:
    """Statusu yenidən hesablayır; dəyişibsə user-i yeniləyir və loyalty_events-ə yazır.

    commit etmir - çağıran tərəf (sifariş yaradılması) öz tranzaksiyasında commit edir.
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
    return round(subtotal * percent / 100, 2)


@dataclass
class Progress:
    current: models.LoyaltyTier
    next: models.LoyaltyTier | None
    spent: float
    remaining: float  # növbəti statusa qədər qalan məbləğ (son pillədə 0)


def progress(db: Session, user: models.User) -> Progress:
    tiers = get_tiers(db)
    spent = total_spent(db, user.id)
    current = next((t for t in tiers if t.code == user.loyalty_level), tiers[0])
    higher = [t for t in tiers if t.min_spent > current.min_spent]
    nxt = higher[0] if higher else None
    remaining = round(max(nxt.min_spent - spent, 0.0), 2) if nxt else 0.0
    return Progress(current=current, next=nxt, spent=spent, remaining=remaining)
