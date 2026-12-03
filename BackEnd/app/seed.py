import os

from sqlalchemy import select, func
from sqlalchemy.orm import Session
from .models import LoyaltyTier, Product, User
from .security import hash_password

# (ad, qiymət AZN, şəkil faylının adı) - frontend/src/data.ts ilə eynidir
FLOWERS = [
    ("Qızılgül", 4, "qizilgul"), ("Lalə", 4, "lale"), ("Pion", 6, "pion"),
    ("Eustoma", 8, "eustoma"), ("Qladiolus", 7, "qladiolus"), ("Zambaq", 8, "zambaq"),
    ("Yasəmən", 4, "yasemen"), ("Gerbera", 5, "gerbera"), ("Xrizantema", 9, "xrizantema"),
    ("İris", 5, "iris"), ("Hortensiya", 5, "hortensiya"), ("Papatya", 5, "papatya"),
    ("Alstromeriya", 6, "alstromeriya"), ("Orxideya", 10, "orxideya"), ("Gipsofila", 4, "gipsofila"),
]


def seed_products(db: Session) -> None:
    """Cədvəl boşdursa, saytdakı güllərlə doldurur."""
    if db.scalar(select(func.count(Product.id))) == 0:
        db.add_all(
            Product(
                name=name, description="", price=float(price), category="Gül",
                image_url=f"/images/flowers/{img}.jpg", stock=100,
            )
            for name, price, img in FLOWERS
        )
        db.commit()


# (kod, ad, minimum ümumi alış AZN, endirim %) - saytdakı "Seçiminə dəyər qatan status" cədvəli ilə eynidir
TIERS = [
    ("silver", "SILVER", 0, 2),
    ("gold", "GOLD", 300, 5),
    ("platinum", "PLATINUM", 650, 10),
    ("diamond", "DIAMOND", 1000, 15),
]


def seed_loyalty_tiers(db: Session) -> None:
    """Status pillələri cədvəli boşdursa doldurur. Sonradan faizi DB-də dəyişmək kifayətdir."""
    if db.scalar(select(func.count(LoyaltyTier.code))) == 0:
        db.add_all(
            LoyaltyTier(code=code, name=name, min_spent=float(min_spent), discount_percent=pct)
            for code, name, min_spent, pct in TIERS
        )
        db.commit()


def seed_admin(db: Session) -> None:
    """.env-də ADMIN_EMAIL və ADMIN_PASSWORD verilibsə, həmin admin hesabını yaradır/təyin edir.

    Parol kodda yazılmır; yalnız .env faylında saxlanılır. Hesab artıq varsa, yalnız admin hüququ verilir.
    """
    email = (os.getenv("ADMIN_EMAIL") or "").strip().lower()
    password = os.getenv("ADMIN_PASSWORD") or ""
    if not email or not password:
        return
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        db.add(
            User(
                full_name="Admin",
                email=email,
                password_hash=hash_password(password),
                is_admin=True,
                role="admin",
            )
        )
    elif not (user.is_admin and user.role == "admin"):
        user.is_admin = True
        user.role = "admin"
    db.commit()
