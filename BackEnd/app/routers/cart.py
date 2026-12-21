from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .. import loyalty, models, schemas
from ..database import get_db
from ..deps import get_current_user

router = APIRouter(prefix="/cart", tags=["cart"])

MAX_QTY = 200  # OrderItemIn ilə eyni limit


def _build_cart(db: Session, user: models.User) -> schemas.CartOut:
    """Səbəti qiymətlərlə birlikdə qurur. Qiymətlər həmişə products cədvəlindən gəlir."""
    rows = db.execute(
        select(models.CartItem, models.Product)
        .join(models.Product, models.Product.id == models.CartItem.product_id)
        .where(models.Product.is_listed.is_(True))
        .where(models.CartItem.user_id == user.id)
        .order_by(models.CartItem.id)
    ).all()

    items = [
        schemas.CartItemOut(
            product_id=p.id,
            name=p.name,
            category=p.category,
            image_url=p.image_url,
            selected_color=ci.selected_color,
            unit_price=p.price,
            quantity=ci.quantity,
            line_total=round(p.price * ci.quantity, 2),
        )
        for ci, p in rows
    ]
    subtotal = round(sum(i.line_total for i in items), 2)

    # Daimi müştəri endirimi səbətdə də göstərilir (sifarişdəki hesablama ilə eynidir)
    tier = loyalty.get_tier(db, user.loyalty_level)
    percent = tier.discount_percent if tier else 0
    discount = loyalty.calc_discount(subtotal, percent)

    return schemas.CartOut(
        items=items,
        count=sum(i.quantity for i in items),
        subtotal=subtotal,
        discount_percent=percent,
        discount=discount,
        total=round(subtotal - discount, 2),
    )


def _find_item(
    db: Session, user_id: int, product_id: int, color: str = ""
) -> models.CartItem | None:
    return db.scalar(
        select(models.CartItem).where(
            models.CartItem.user_id == user_id,
            models.CartItem.product_id == product_id,
            models.CartItem.selected_color == color,
        )
    )


def _add(db: Session, user_id: int, product_id: int, color: str, quantity: int) -> None:
    item = _find_item(db, user_id, product_id, color)
    if item:
        item.quantity = min(item.quantity + quantity, MAX_QTY)
    else:
        db.add(
            models.CartItem(
                user_id=user_id, product_id=product_id, selected_color=color, quantity=quantity
            )
        )
    db.flush()  # autoflush söndürülüb: eyni sorğuda təkrarlanan sətir ikinci dəfə yaranmasın


@router.get("", response_model=schemas.CartOut)
def get_cart(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Səbətin cari vəziyyəti."""
    return _build_cart(db, user)


@router.post("/items", response_model=schemas.CartOut, status_code=status.HTTP_201_CREATED)
def add_item(
    data: schemas.CartAdd,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Gülü səbətə əlavə edir. Eyni gül + eyni rəng artıq səbətdədirsə miqdarı artırır."""
    if not db.scalar(select(models.Product.is_listed).where(models.Product.id == data.product_id)):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Gül tapılmadı")

    _add(db, user.id, data.product_id, data.selected_color, data.quantity)
    db.commit()
    return _build_cart(db, user)


@router.post("/merge", response_model=schemas.CartOut)
def merge_cart(
    data: schemas.CartMergeIn,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Giriş edən istifadəçinin qonaq (brauzer) səbətini hesab səbətinə əlavə edir.

    Bazada olmayan gül ID-ləri səssizcə keçilir.
    """
    existing = set(
        db.scalars(
            select(models.Product.id).where(models.Product.is_listed.is_(True), models.Product.id.in_({i.product_id for i in data.items}))
        ).all()
    )
    for item in data.items:
        if item.product_id in existing:
            _add(db, user.id, item.product_id, item.selected_color, item.quantity)
    db.commit()
    return _build_cart(db, user)


@router.patch("/items/{product_id}", response_model=schemas.CartOut)
def change_quantity(
    product_id: int,
    data: schemas.CartChange,
    color: str = Query(default="", max_length=20),
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Miqdarı artırır (+1) və ya azaldır (-1). 0-a düşəndə gül səbətdən çıxır.

    Rəngli gül üçün ?color=red kimi rəng də verilir.
    """
    item = _find_item(db, user.id, product_id, color)
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Bu gül səbətdə yoxdur")

    new_qty = item.quantity + data.delta
    if new_qty <= 0:
        db.delete(item)
    else:
        item.quantity = min(new_qty, MAX_QTY)
    db.commit()
    return _build_cart(db, user)


@router.delete("/items/{product_id}", response_model=schemas.CartOut)
def remove_item(
    product_id: int,
    color: str = Query(default="", max_length=20),
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Gülü (verilən rəngdə) səbətdən tamamilə silir, miqdarından asılı olmayaraq."""
    item = _find_item(db, user.id, product_id, color)
    if item is not None:
        db.delete(item)
        db.commit()
    return _build_cart(db, user)


@router.delete("", response_model=schemas.CartOut)
def clear_cart(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Bütün səbəti təmizləyir."""
    db.execute(delete(models.CartItem).where(models.CartItem.user_id == user.id))
    db.commit()
    return _build_cart(db, user)
