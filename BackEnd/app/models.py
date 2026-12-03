from datetime import date, datetime, timezone

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def _now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    full_name: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    # Yalnız Google ilə daxil olanların parolu olmur
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    google_id: Mapped[str | None] = mapped_column(
        String(64), unique=True, index=True, nullable=True
    )
    # Şəxsi kabinet: standart çatdırılma ünvanı və doğum tarixi (ixtiyari)
    address: Mapped[str | None] = mapped_column(String(255), nullable=True)
    birth_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    # Daimi müştəri statusu: qeydiyyatdan sonra SILVER. Cədvəl: loyalty_tiers.code
    loyalty_level: Mapped[str] = mapped_column(String(20), default="silver")
    is_admin: Mapped[bool] = mapped_column(Boolean, default=False)
    # "user" | "company" | "admin". Admin-lər üçün is_admin=True də saxlanılır (köhnə kodla uyğunluq)
    role: Mapped[str] = mapped_column(String(20), default="user")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=_now)


class Product(Base):
    __tablename__ = "products"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(150), index=True)
    description: Mapped[str] = mapped_column(Text, default="")
    price: Mapped[float] = mapped_column(Float)
    category: Mapped[str] = mapped_column(String(50), index=True)
    image_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    stock: Mapped[int] = mapped_column(default=0)
    # Şirkətin əlavə etdiyi məhsulda şirkətin id-si; sayt məhsullarında (seed) boşdur
    company_id: Mapped[int | None] = mapped_column(ForeignKey("companies.id"), nullable=True, index=True)


# ---------------- Sevimlilər ----------------
class Favorite(Base):
    __tablename__ = "favorites"
    __table_args__ = (UniqueConstraint("user_id", "product_id", name="uq_favorite_user_product"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=_now)


# ---------------- Sifarişlər ----------------
class Order(Base):
    __tablename__ = "orders"

    id: Mapped[int] = mapped_column(primary_key=True)
    # Qonaq sifarişində user_id boş qalır
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), index=True, nullable=True)
    customer_name: Mapped[str] = mapped_column(String(100))
    phone: Mapped[str] = mapped_column(String(30))
    address: Mapped[str] = mapped_column(String(255))
    receiver_name: Mapped[str] = mapped_column(String(100))
    receiver_phone: Mapped[str] = mapped_column(String(30))
    payment_method: Mapped[str] = mapped_column(String(10), default="cash")
    # Aşağıdakı 5 sütun əvvəlki versiyadan qalıb və istifadə olunmur; mövcud bazanı silməmək üçün saxlanılır
    wrapping: Mapped[str | None] = mapped_column(String(20), nullable=True)
    ribbon: Mapped[str | None] = mapped_column(String(20), nullable=True)
    card_message: Mapped[str | None] = mapped_column(String(200), nullable=True)
    subtotal: Mapped[float] = mapped_column(Float)
    discount: Mapped[float] = mapped_column(Float, default=0.0)
    # Sifariş verilən andakı status və faiz (sonradan tier dəyişsə də tarixçə dəyişməsin)
    loyalty_level: Mapped[str | None] = mapped_column(String(20), nullable=True)
    discount_percent: Mapped[int] = mapped_column(Integer, default=0)
    total: Mapped[float] = mapped_column(Float)
    points_earned: Mapped[int] = mapped_column(default=0)
    status: Mapped[str] = mapped_column(String(20), default="new")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=_now)

    items: Mapped[list["OrderItem"]] = relationship(
        back_populates="order", cascade="all, delete-orphan"
    )


class OrderItem(Base):
    __tablename__ = "order_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"), index=True)
    product_id: Mapped[int | None] = mapped_column(ForeignKey("products.id"), nullable=True)
    name: Mapped[str] = mapped_column(String(150))
    unit_price: Mapped[float] = mapped_column(Float)
    quantity: Mapped[int] = mapped_column()
    selected_color: Mapped[str | None] = mapped_column(String(20), nullable=True)

    order: Mapped["Order"] = relationship(back_populates="items")


# ---------------- Daimi müştəri (Loyalty) ----------------
class LoyaltyTier(Base):
    """Status pillələri. Hədd və faizlər kodda yox, burada saxlanılır (seed.py ilə doldurulur)."""

    __tablename__ = "loyalty_tiers"

    code: Mapped[str] = mapped_column(String(20), primary_key=True)  # silver, gold, ...
    name: Mapped[str] = mapped_column(String(50))  # SILVER, GOLD, ...
    # Statusa çatmaq üçün lazım olan ümumi alış məbləği (AZN)
    min_spent: Mapped[float] = mapped_column(Float, default=0.0, index=True)
    discount_percent: Mapped[int] = mapped_column(Integer, default=0)


class LoyaltyEvent(Base):
    """İstifadəçinin statusunun dəyişmə tarixçəsi (qeydiyyat, yüksəliş)."""

    __tablename__ = "loyalty_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    previous_level: Mapped[str | None] = mapped_column(String(20), nullable=True)
    new_level: Mapped[str] = mapped_column(String(20))
    reason: Mapped[str] = mapped_column(String(100))  # "registration", "order:15" ...
    created_at: Mapped[datetime] = mapped_column(DateTime, default=_now)


# ---------------- Səbət ----------------
class CartItem(Base):
    """Daxil olmuş istifadəçinin səbəti. Hər (istifadəçi, gül) cütü üçün bir sətir, miqdar quantity-dədir."""

    __tablename__ = "cart_items"
    __table_args__ = (
        UniqueConstraint("user_id", "product_id", "selected_color", name="uq_cart_user_product_color"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"))
    # Eyni gülün fərqli rəngləri ayrı sətirdir. Boş sətir = rəng seçilməyib (NULL yox:
    # unikal məhdudiyyətdə NULL-lar bir-birinə bərabər sayılmır)
    selected_color: Mapped[str] = mapped_column(String(20), default="")
    quantity: Mapped[int] = mapped_column(Integer, default=1)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=_now, onupdate=_now)


# ---------------- Şirkətlər (partnyorlar) ----------------
class Company(Base):
    """Şirkət müraciəti. Hər şirkətin öz User hesabı var (role="company").

    status: pending (admin təsdiqi gözləyir) -> approved | rejected. Yalnız approved şirkət daxil ola bilər.
    """

    __tablename__ = "companies"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), unique=True)
    name: Mapped[str] = mapped_column(String(100))
    phone: Mapped[str] = mapped_column(String(30))
    address: Mapped[str] = mapped_column(String(255))
    sector: Mapped[str] = mapped_column(String(20))  # flowers | gifts | decor | other
    document_name: Mapped[str] = mapped_column(String(150))
    document_path: Mapped[str] = mapped_column(String(300))  # fayl adı (<uuid>.<ext>), qovluq: BackEnd/uploads/company_docs
    status: Mapped[str] = mapped_column(String(20), default="pending", index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=_now)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    user: Mapped["User"] = relationship()
