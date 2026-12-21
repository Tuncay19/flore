import re
from datetime import date, datetime, timedelta, timezone
from typing import Annotated, Any, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    EmailStr,
    Field,
    field_validator,
    model_validator,
)

# Bazada vaxt UTC saxlanılır, amma SQLite saat qurşağını itirir. "Z"/+00:00 olmasa brauzer
# onu yerli vaxt sayır və Bakıda 4 saat geri göstərir.
UtcDatetime = Annotated[
    datetime, AfterValidator(lambda v: v if v.tzinfo else v.replace(tzinfo=timezone.utc))
]


def baku_today() -> date:
    return datetime.now(timezone(timedelta(hours=4))).date()


def validate_birth_date(value: date) -> date:
    if value > baku_today():
        raise ValueError("Doğum tarixi gələcəkdə ola bilməz.")
    return value


def check_password_size(value: str) -> str:
    if len(value.encode("utf-8")) > 72:
        raise ValueError("Şifrə 72 baytdan uzun ola bilməz.")
    return value


BirthDate = Annotated[date, AfterValidator(validate_birth_date)]
Password = Annotated[str, AfterValidator(check_password_size)]


class RegisterIn(BaseModel):
    @field_validator("full_name", "phone", mode="before")
    @classmethod
    def trim_fields(cls, value):
        return value.strip() if isinstance(value, str) else value

    full_name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    phone: str | None = Field(default=None, max_length=30)
    country_code: str | None = Field(default=None, max_length=8)
    birth_date: BirthDate | None = None
    password: Password = Field(min_length=8, max_length=72)


class LoginIn(BaseModel):
    email: EmailStr
    password: Password


class GoogleLoginIn(BaseModel):
    credential: str


class UserOut(BaseModel):
    id: int
    full_name: str
    email: EmailStr
    phone: str | None
    country_code: str | None
    birth_date: date | None
    address: str | None = None
    loyalty_level: str = "silver"
    is_admin: bool
    role: str = "user"
    created_at: UtcDatetime
    model_config = {"from_attributes": True}

    @model_validator(mode="after")
    def admin_role(self):
        # is_admin=True olan köhnə hesablar da "admin" kimi görünsün
        if self.is_admin:
            self.role = "admin"
        return self


class ProfileUpdate(BaseModel):
    model_config = {"str_strip_whitespace": True}

    full_name: str | None = Field(default=None, min_length=2, max_length=100)
    phone: str | None = Field(default=None, max_length=30)
    address: str | None = Field(default=None, max_length=255)
    birth_date: BirthDate | None = None


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ProductOut(BaseModel):
    id: int
    name: str
    description: str
    price: float
    category: str
    image_url: str | None
    stock: int
    model_config = {"from_attributes": True}


class FavoriteOut(BaseModel):
    product_id: int
    favorite: bool


# The compatibility order endpoints retained from the latest repository version.
class OrderItemIn(BaseModel):
    product_id: int = Field(ge=1)
    quantity: int = Field(ge=1, le=200)
    selected_color: str | None = Field(default=None, max_length=20)


class OrderIn(BaseModel):
    model_config = {"str_strip_whitespace": True}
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


class FloristPlan(BaseModel):
    model_config = {"from_attributes": True}

    style: str
    shape: str
    wrapping: str
    color_tone: str | None
    ribbon_color: str | None
    latest_instruction: str | None


class PreparationDetails(BaseModel):
    delivery_date: str | None = None
    delivery_slot: str | None = None
    note: str | None = None
    card_style: str | None = None
    bouquet: FloristPlan | None = None


class OrderOut(PreparationDetails):
    delivery_minor: int = 0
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
    created_at: UtcDatetime
    items: list[OrderItemOut]
    model_config = {"from_attributes": True}


class CatalogItem(BaseModel):
    id: int
    name: str
    price_minor: int
    moods: list[str]


class AssistantIn(BaseModel):
    budget: int = Field(ge=4, le=500)
    mood: str | None = Field(default=None, max_length=30)
    message: str | None = Field(default=None, max_length=500)


class AssistantItem(CatalogItem):
    quantity: int = Field(ge=1, le=5)


class AssistantOut(BaseModel):
    provider_status: str
    disclaimer: str
    total_minor: int
    items: list[AssistantItem]


class QuoteItemIn(BaseModel):
    product_id: int = Field(strict=True, ge=1)
    quantity: int = Field(strict=True, ge=1, le=99)


class QuoteItemOut(QuoteItemIn):
    name: str
    unit_price_minor: int
    line_total_minor: int


class QuoteIn(BaseModel):
    items: list[QuoteItemIn] = Field(min_length=1, max_length=50)
    delivery_zone: Literal["central", "outer"]


class QuoteOut(BaseModel):
    items: list[QuoteItemOut]
    subtotal_minor: int
    delivery_minor: int
    discount_minor: int
    total_minor: int
    loyalty_level: str | None
    loyalty_label: str | None
    discount_percent: int


def validate_phone(value: str) -> str:
    digits = re.sub(r"[^0-9]", "", value)
    if not re.fullmatch(r"\+?[0-9 ()-]+", value) or not 5 <= len(digits) <= 15:
        raise ValueError("Telefon nömrəsini yoxlayın.")
    return value


class OrderRequestIn(QuoteIn):
    expected_total_minor: int | None = Field(default=None, ge=0, strict=True)

    @field_validator("contact_name", "phone", "recipient_name", "address", mode="before")
    @classmethod
    def trim_contact(cls, value):
        return value.strip() if isinstance(value, str) else value

    contact_name: str = Field(min_length=2, max_length=100)
    phone: Annotated[str, AfterValidator(validate_phone)] = Field(min_length=5, max_length=30)
    recipient_name: str = Field(min_length=2, max_length=100)
    address: str = Field(min_length=5, max_length=255)
    delivery_date: str | None = Field(default=None, max_length=10)
    delivery_slot: Literal["10:00–13:00", "13:00–16:00", "16:00–19:00"] | None = None
    note: str | None = Field(default=None, max_length=180)
    card_style: Literal["rose", "ivory", "night"] | None = None
    bouquet_plan_id: str | None = Field(default=None, min_length=36, max_length=36)

    @field_validator("delivery_date")
    @classmethod
    def validate_delivery_date(cls, value: str | None):
        if value is None:
            return None
        when = date.fromisoformat(value)
        if when.isoformat() != value or when < baku_today():
            raise ValueError("Çatdırılma tarixi etibarsızdır.")
        return value


class OrderRequestOut(BaseModel):
    id: int
    status: str
    subtotal_minor: int
    delivery_minor: int
    discount_minor: int
    total_minor: int
    loyalty_level: str | None
    created_at: UtcDatetime
    model_config = {"from_attributes": True}


class OrderStatusIn(BaseModel):
    status: Literal["new", "preparing", "delivering", "delivered", "confirmed", "completed", "cancelled", "refunded"]


BouquetStyle = Literal["Romantik", "Minimal", "Klassik", "Premium", "Modern", "Pastel", "Dramatik", "Zərif"]
BouquetShape = Literal["Dairəvi", "Uzunsov", "Sərbəst", "Kaskad"]
BouquetWrapping = Literal["Sadə kağız", "Premium mat kağız", "Lentli", "Qablaşdırmasız"]


class BouquetItemIn(QuoteItemIn):
    pass


class BouquetPlanIn(BaseModel):
    items: list[BouquetItemIn] = Field(min_length=1, max_length=50)
    style: BouquetStyle = "Romantik"
    shape: BouquetShape = "Dairəvi"
    wrapping: BouquetWrapping = "Premium mat kağız"
    color_tone: str | None = Field(default=None, max_length=40)
    ribbon_color: str | None = Field(default=None, max_length=40)


class BouquetRefineIn(BaseModel):
    instruction: str = Field(min_length=3, max_length=280)


class BouquetPlanOut(BaseModel):
    id: str
    items: list[dict[str, Any]]
    plan: dict[str, Any]
    style: BouquetStyle
    shape: BouquetShape
    wrapping: BouquetWrapping
    color_tone: str | None
    ribbon_color: str | None
    latest_instruction: str | None
    created_at: UtcDatetime
    updated_at: UtcDatetime


class BouquetPlanVersionOut(BaseModel):
    id: int
    reason: str
    created_at: UtcDatetime
    style: BouquetStyle
    shape: BouquetShape
    wrapping: BouquetWrapping


class LoyaltyEventOut(BaseModel):
    previous_level: str | None
    new_level: str
    reason: str
    created_at: UtcDatetime
    model_config = {"from_attributes": True}


class LoyaltyOut(BaseModel):
    tiers: list["TierOut"]
    level: str
    discount_percent: int
    completed_spend_minor: int
    next_level: str | None
    amount_to_next_minor: int | None
    history: list[LoyaltyEventOut]


class RecipientIn(BaseModel):
    model_config = {"str_strip_whitespace": True}
    name: str = Field(min_length=2, max_length=100)
    phone: str | None = Field(default=None, max_length=30)
    address: str | None = Field(default=None, max_length=300)
    favorite_flowers: str | None = Field(default=None, max_length=300)


class RecipientOut(RecipientIn):
    id: int
    created_at: UtcDatetime
    model_config = {"from_attributes": True}


class OccasionIn(BaseModel):
    model_config = {"str_strip_whitespace": True}
    title: str = Field(min_length=2, max_length=100)
    recipient_name: str = Field(min_length=2, max_length=100)
    event_date: datetime
    reminder: str = Field(default="3 gün əvvəl", max_length=40)
    note: str | None = Field(default=None, max_length=300)


class OccasionOut(OccasionIn):
    id: int
    created_at: UtcDatetime
    model_config = {"from_attributes": True}


# Main branch admin, company and authenticated-cart API contracts.
class TierOut(BaseModel):
    code: str
    name: str
    min_spent: float
    discount_percent: int
    model_config = {"from_attributes": True}


class CartAdd(BaseModel):
    product_id: int
    quantity: int = Field(default=1, ge=1, le=200)
    selected_color: str = Field(default="", max_length=20)


class CartMergeIn(BaseModel):
    items: list[CartAdd] = Field(max_length=100)


class CartChange(BaseModel):
    delta: int = Field(ge=-200, le=200)


class CartItemOut(BaseModel):
    product_id: int
    name: str
    category: str
    image_url: str | None
    selected_color: str
    unit_price: float
    quantity: int
    line_total: float


class CartOut(BaseModel):
    items: list[CartItemOut]
    count: int
    subtotal: float
    discount_percent: int
    discount: float
    total: float


SECTORS = Literal["flowers", "gifts", "other"]


class CompanyRegisterIn(BaseModel):
    @field_validator("company_name", "email", "phone", "address", "document_name", mode="before")
    @classmethod
    def trim_fields(cls, value):
        return value.strip() if isinstance(value, str) else value

    company_name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    phone: str = Field(min_length=5, max_length=30)
    address: str = Field(min_length=3, max_length=255)
    sector: SECTORS
    password: Password = Field(min_length=8, max_length=72)
    document_name: str = Field(min_length=1, max_length=150)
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
    created_at: UtcDatetime
    reviewed_at: UtcDatetime | None


class CompanyStatusIn(BaseModel):
    status: Literal["approved", "rejected"]


class CompanyProductIn(BaseModel):
    model_config = {"str_strip_whitespace": True}
    name: str = Field(min_length=1, max_length=150)
    price: float = Field(ge=0.01, le=100000, multiple_of=0.01)
    description: str = Field(default="", max_length=2000)
    image: str | None = Field(default=None, max_length=8_000_000)


class CompanyProductOut(BaseModel):
    id: int
    name: str
    price: float
    description: str
    image: str | None


class CatalogProductOut(BaseModel):
    id: int
    name: str
    price: float
    description: str
    image: str | None
    company_name: str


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
    created_at: UtcDatetime


class AdminOrderOut(PreparationDetails):
    allowed_statuses: list[str] = Field(default_factory=list)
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
    created_at: UtcDatetime
    items: list[OrderItemOut]


class CompanyOrderStatusIn(BaseModel):
    status: Literal["preparing", "delivering", "delivered"]


class CompanyOrderOut(PreparationDetails):
    allowed_statuses: list[str] = Field(default_factory=list)
    id: int
    created_at: UtcDatetime
    status: str
    customer_name: str
    phone: str
    address: str
    receiver_name: str
    receiver_phone: str
    payment_method: str
    items: list[OrderItemOut]
    my_total: float
    can_update_status: bool


class TopProductOut(BaseModel):
    name: str
    quantity: int
    revenue: float


class SaleOut(BaseModel):
    order_id: int
    created_at: UtcDatetime
    status: str
    name: str
    quantity: int
    unit_price: float
    line_total: float


class CompanyStatsOut(BaseModel):
    revenue_total: float
    sold_quantity: int
    orders_total: int
    top_product: TopProductOut | None
    sales: list[SaleOut]


class MessageOut(BaseModel):
    message: str
