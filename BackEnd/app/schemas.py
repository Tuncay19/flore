from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator


# ---------------- Auth ----------------
class RegisterIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    phone: str | None = Field(default=None, max_length=30)
    password: str = Field(min_length=8, max_length=72)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class GoogleLoginIn(BaseModel):
    # Frontend-də Google düyməsinə basandan sonra gələn "credential" (ID token)
    credential: str


class UserOut(BaseModel):
    id: int
    full_name: str
    email: EmailStr
    phone: str | None
    address: str | None = None
    birth_date: date | None = None
    loyalty_level: str = "silver"
    is_admin: bool
    role: str = "user"
    created_at: datetime

    model_config = {"from_attributes": True}

    @model_validator(mode="after")
    def admin_role(self):
        # is_admin=True olan köhnə hesablar da "admin" kimi görünsün
        if self.is_admin:
            self.role = "admin"
        return self


class ProfileUpdate(BaseModel):
    """Şəxsi kabinetdə dəyişdirilə bilən sahələr. Göndərilməyən sahələrə toxunulmur."""

    full_name: str | None = Field(default=None, min_length=2, max_length=100)
    phone: str | None = Field(default=None, max_length=30)
    address: str | None = Field(default=None, max_length=255)
    birth_date: date | None = None


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# ---------------- Məhsullar ----------------
class ProductOut(BaseModel):
    id: int
    name: str
    description: str
    price: float
    category: str
    image_url: str | None
    stock: int

    model_config = {"from_attributes": True}


# ---------------- Sevimlilər ----------------
class FavoriteOut(BaseModel):
    product_id: int
    favorite: bool


# ---------------- Sifarişlər ----------------
class OrderItemIn(BaseModel):
    product_id: int
    quantity: int = Field(ge=1, le=200)
    selected_color: str | None = Field(default=None, max_length=20)


class OrderIn(BaseModel):
    customer_name: str = Field(min_length=2, max_length=100)
    phone: str = Field(min_length=5, max_length=30)
    address: str = Field(min_length=3, max_length=255)
    receiver_name: str = Field(min_length=2, max_length=100)
    receiver_phone: str = Field(min_length=5, max_length=30)
    payment_method: Literal["cash", "card"] = "cash"
    items: list[OrderItemIn] = Field(min_length=1, max_length=50)


class OrderItemOut(BaseModel):
    product_id: int | None
    name: str
    unit_price: float
    quantity: int
    selected_color: str | None = None

    model_config = {"from_attributes": True}


class OrderOut(BaseModel):
    id: int
    subtotal: float
    discount: float
    discount_percent: int
    loyalty_level: str | None
    total: float
    status: str
    payment_method: str
    address: str
    receiver_name: str
    created_at: datetime
    items: list[OrderItemOut]

    model_config = {"from_attributes": True}


# ---------------- Daimi müştəri (Loyalty) ----------------
class TierOut(BaseModel):
    code: str
    name: str
    min_spent: float
    discount_percent: int

    model_config = {"from_attributes": True}


class LoyaltyOut(BaseModel):
    level: TierOut  # cari status
    total_spent: float  # ümumi alış (AZN)
    next_level: TierOut | None  # son pillədə None
    remaining_to_next: float  # növbəti statusa qədər qalan məbləğ
    progress_percent: int  # 0-100, irəliləyiş zolağı üçün
    tiers: list[TierOut]  # bütün pillələr (səhifədəki cədvəl üçün)


class LoyaltyEventOut(BaseModel):
    previous_level: str | None
    new_level: str
    reason: str
    created_at: datetime

    model_config = {"from_attributes": True}


# ---------------- Səbət ----------------
class CartAdd(BaseModel):
    product_id: int
    quantity: int = Field(default=1, ge=1, le=200)
    selected_color: str = Field(default="", max_length=20)


class CartMergeIn(BaseModel):
    """Giriş edən istifadəçinin qonaq səbətini hesabına köçürmək üçün."""

    items: list[CartAdd] = Field(max_length=100)


class CartChange(BaseModel):
    """+1 = artır, -1 = azalt. Miqdar 0-a düşərsə gül səbətdən çıxarılır."""

    delta: int = Field(ge=-200, le=200)

    @field_validator("delta")
    @classmethod
    def not_zero(cls, v: int) -> int:
        if v == 0:
            raise ValueError("delta 0 ola bilməz")
        return v


class CartItemOut(BaseModel):
    product_id: int
    name: str
    category: str
    image_url: str | None
    selected_color: str
    unit_price: float
    quantity: int
    line_total: float  # unit_price * quantity


class CartOut(BaseModel):
    items: list[CartItemOut]
    count: int  # ümumi gül sayı (səbət ikonundakı rəqəm)
    subtotal: float
    discount_percent: int  # daimi müştəri endirimi
    discount: float
    total: float  # "Cəmi"


# ---------------- Şirkətlər ----------------
SECTORS = Literal["flowers", "gifts", "decor", "other"]


class CompanyRegisterIn(BaseModel):
    company_name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    phone: str = Field(min_length=5, max_length=30)
    address: str = Field(min_length=3, max_length=255)
    sector: SECTORS
    password: str = Field(min_length=8, max_length=72)
    document_name: str = Field(min_length=1, max_length=150)
    # "data:application/pdf;base64,...." (PDF, JPG və ya PNG; ən çox 3 MB)
    document_data: str = Field(min_length=20, max_length=5_000_000)


class CompanyOut(BaseModel):
    id: int
    name: str
    email: EmailStr
    phone: str
    address: str
    sector: str
    status: Literal["pending", "approved", "rejected"]
    document_name: str
    created_at: datetime
    reviewed_at: datetime | None


class CompanyStatusIn(BaseModel):
    status: Literal["approved", "rejected"]


class CompanyProductIn(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    price: float = Field(gt=0, le=100000)
    description: str = Field(default="", max_length=2000)
    image: str | None = Field(default=None, max_length=8_000_000)  # data URL


class CompanyProductOut(BaseModel):
    id: int
    name: str
    price: float
    description: str
    image: str | None  # "/uploads/product-images/<fayl>" (frontend API ünvanını əlavə edir)


class CatalogProductOut(BaseModel):
    """Mağazada göstərilən şirkət məhsulu (açıq endpoint)."""

    id: int
    name: str
    price: float
    description: str
    image: str | None
    company_name: str


# ---------------- Admin ----------------
class AdminStatsOut(BaseModel):
    companies_total: int
    companies_pending: int
    companies_approved: int
    companies_rejected: int
    users_total: int
    orders_total: int
    revenue_total: float


class AdminUserOut(BaseModel):
    id: int
    full_name: str
    email: EmailStr
    role: str
    loyalty_level: str
    created_at: datetime


# Sifariş statusları: yeni -> hazırlanır -> yoldadır -> çatdırılıb (və ya ləğv edilib)
OrderStatus = Literal["new", "preparing", "delivering", "delivered", "cancelled"]


class OrderStatusIn(BaseModel):
    status: OrderStatus


class AdminOrderOut(BaseModel):
    id: int
    customer_name: str
    phone: str
    address: str
    receiver_name: str
    receiver_phone: str
    payment_method: str
    user_id: int | None
    total: float
    status: str
    created_at: datetime
    items: list[OrderItemOut]


# ---------------- Şirkətin sifarişləri ----------------
class CompanyOrderStatusIn(BaseModel):
    # Şirkət ləğv edə bilməz (ləğvi admin edir)
    status: Literal["preparing", "delivering", "delivered"]


class CompanyOrderOut(BaseModel):
    id: int
    created_at: datetime
    status: str
    customer_name: str
    phone: str
    address: str
    receiver_name: str
    receiver_phone: str
    payment_method: str
    items: list[OrderItemOut]  # yalnız bu şirkətin məhsulları
    my_total: float  # bu şirkətin məhsullarının məbləği
    can_update_status: bool  # sifariş yalnız bu şirkətin məhsullarından ibarətdirsə True


class MessageOut(BaseModel):
    message: str
