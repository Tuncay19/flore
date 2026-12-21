from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session, selectinload

from .. import loyalty, models, schemas
from ..database import get_db
from ..deps import get_current_user

router = APIRouter(prefix="/orders", tags=["orders"])


@router.post("", response_model=schemas.OrderOut, status_code=201)
def create_order(
    data: schemas.OrderIn,
    user: models.User = Depends(get_current_user),  # giriş məcburidir: qonaq sifariş verə bilməz
    db: Session = Depends(get_db),
):
    """Sifariş yaradır (yalnız daxil olmuş istifadəçi). Qiymətlər həmişə bazadan götürülür
    (frontend-in göndərdiyi qiymətə güvənmirik). Sifariş istifadəçinin hesabına bağlanır."""
    # Eyni gülün fərqli rəngləri ayrı sətirdir: açar = (gül, rəng)
    lines: dict[tuple[int, str | None], int] = {}
    for item in data.items:
        key = (item.product_id, item.selected_color or None)
        lines[key] = lines.get(key, 0) + item.quantity

    product_ids = {pid for pid, _ in lines}
    products = {
        p.id: p
        for p in db.scalars(select(models.Product).where(models.Product.id.in_(product_ids), models.Product.is_listed.is_(True))).all()
    }
    if len(products) != len(product_ids):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Məhsul tapılmadı")

    subtotal = round(sum(products[pid].price * qty for (pid, _), qty in lines.items()), 2)

    # Daimi müştəri endirimi: yalnız daxil olmuş istifadəçiyə, sifariş andakı statusa görə.
    percent = 0
    level: str | None = None
    if user is not None:
        loyalty.sync_level(db, user, "sync")  # köhnə hesablarda status geridə qalıbsa düzəlt
        tier = loyalty.get_tier(db, user.loyalty_level)
        if tier is not None:
            percent, level = tier.discount_percent, tier.code
    discount = loyalty.calc_discount(subtotal, percent)
    total = round(subtotal - discount, 2)

    order = models.Order(
        user_id=user.id if user is not None else None,
        customer_name=data.customer_name.strip(),
        phone=data.phone.strip(),
        address=data.address.strip(),
        receiver_name=data.receiver_name.strip(),
        receiver_phone=data.receiver_phone.strip(),
        payment_method=data.payment_method,
        subtotal=subtotal,
        discount=discount,
        discount_percent=percent,
        loyalty_level=level,
        total=total,
        subtotal_minor=round(subtotal * 100), discount_minor=round(discount * 100),
        total_minor=round(total * 100), points_earned=0,
    )
    for (pid, color), qty in lines.items():
        product = products[pid]
        order.items.append(
            models.OrderItem(
                product_id=product.id,
                company_id=product.company_id,
                name=product.name,
                unit_price=product.price,
                quantity=qty,
                selected_color=color,
            )
        )
    db.add(order)
    db.flush()  # order.id lazımdır və total_spent bu sifarişi də saysın

    # Yeni ümumi məbləğ hədd keçibsə status yüksəlir (növbəti sifarişdən etibarən keçərli olur)
    if user is not None:
        loyalty.sync_level(db, user, f"order:{order.id}")
        # Sifariş tamamlandı: serverdəki səbət təmizlənir
        db.execute(delete(models.CartItem).where(models.CartItem.user_id == user.id))

    db.commit()
    db.refresh(order)
    return schemas.OrderOut.model_validate(order)


@router.get("", response_model=list[schemas.OrderOut])
def my_orders(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    stmt = (
        select(models.Order)
        .where(models.Order.user_id == user.id)
        .options(selectinload(models.Order.items))
        .order_by(models.Order.created_at.desc(), models.Order.id.desc())
    )
    return [schemas.OrderOut.model_validate(o) for o in db.scalars(stmt).all()]


# Müştəri sifarişi yalnız bu statuslarda ləğv edə bilər (hazırlanmağa başlayandan sonra yox)
CUSTOMER_CAN_CANCEL = {"new"}


@router.post("/{order_id}/cancel", response_model=schemas.OrderOut)
def cancel_order(
    order_id: int,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Müştəri öz sifarişini ləğv edir (yalnız "Qəbul edildi" statusunda)."""
    order = db.scalar(
        select(models.Order)
        .options(selectinload(models.Order.items))
        .where(models.Order.id == order_id, models.Order.user_id == user.id)
    )
    if order is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Sifariş tapılmadı")
    if order.status == "cancelled":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Sifariş artıq ləğv edilib")
    if order.status not in CUSTOMER_CAN_CANCEL:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Sifariş artıq hazırlanır və ya çatdırılır, ləğv etmək mümkün deyil. Bizimlə əlaqə saxlayın.",
        )

    order.status = "cancelled"
    db.flush()
    # Ləğv olunmuş sifariş ümumi alışa sayılmır: daimi müştəri statusu yenidən hesablanır
    loyalty.sync_level(db, user, f"order-cancel:{order.id}")
    db.commit()
    db.refresh(order)
    return schemas.OrderOut.model_validate(order)
