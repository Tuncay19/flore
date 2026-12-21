import os

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .models import LoyaltyTier, Product, User
from .pricing import CATALOG, LOYALTY_LEVELS
from .security import hash_password, verify_password

IMAGE_EXTENSIONS = {
    "qizilgul": "webp", "lale": "jpeg", "pion": "jpeg", "eustoma": "jpeg",
    "qladiolus": "jpeg", "iris": "webp", "hortensiya": "jpeg", "papatya": "webp",
    "orxideya": "jpeg",
}


def seed_products(db: Session) -> None:
    """Kataloqu ilkin doldurur və məhsul şəkil yollarını sinxron saxlayır."""
    if db.scalar(select(func.count(Product.id))) == 0:
        db.add_all(
            Product(name=flower.name, description="", price=flower.price_minor / 100,
                    category="Gül", image_url=f"/images/flowers/{flower.image_key}.{IMAGE_EXTENSIONS.get(flower.image_key, 'jpg')}", stock=100)
            for flower in CATALOG
        )
        db.commit()
        return

    expected_image_urls = {
        flower.name: f"/images/flowers/{flower.image_key}.{IMAGE_EXTENSIONS.get(flower.image_key, 'jpg')}"
        for flower in CATALOG
    }
    products = db.scalars(select(Product)).all()
    changed = False
    for product in products:
        if product.id > len(CATALOG) or CATALOG[product.id - 1].name != product.name:
            continue
        expected_url = expected_image_urls.get(product.name)
        if expected_url and product.image_url != expected_url:
            product.image_url = expected_url
            changed = True
    if changed:
        db.commit()


def seed_loyalty_tiers(db: Session) -> None:
    for level in LOYALTY_LEVELS:
        row = db.get(LoyaltyTier, level.code)
        if not row:
            row = LoyaltyTier(code=level.code)
            db.add(row)
        row.name = level.label
        row.min_spent = level.minimum_minor / 100
        row.discount_percent = level.discount_percent
    db.commit()


def seed_admin(db: Session) -> None:
    """İlkin admini yalnız server mühitində verilən ADMIN_EMAIL/PASSWORD ilə qurur."""
    email = (os.getenv("ADMIN_EMAIL") or "").strip().lower()
    password = os.getenv("ADMIN_PASSWORD") or ""
    if not email or not password:
        return
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        db.add(User(full_name="Admin", email=email, password_hash=hash_password(password), is_admin=True, role="admin"))
    elif not (user.is_admin and user.role == "admin"):
        # Təkcə e-poçt ünvanının uyğunluğu mövcud hesabı admin etməməlidir.
        if user.role == "company" or not user.password_hash or not verify_password(password, user.password_hash):
            return
        user.is_admin = True
        user.role = "admin"
    db.commit()
