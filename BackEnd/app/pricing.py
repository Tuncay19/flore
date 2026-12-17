"""Authoritative Florè catalogue, delivery and status calculations.

Amounts are always expressed in qəpik in this module. Browser-submitted prices
and totals are intentionally ignored by checkout endpoints.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class CatalogFlower:
    id: int
    name: str
    price_minor: int
    moods: tuple[str, ...]
    image_key: str


CATALOG: tuple[CatalogFlower, ...] = (
    CatalogFlower(1, "Qızılgül", 400, ("Romantik", "Klassik", "Dramatik"), "qizilgul"),
    CatalogFlower(2, "Lalə", 400, ("Minimal", "Parlaq", "Pastel"), "lale"),
    CatalogFlower(3, "Pion", 600, ("Romantik", "Pastel", "Zərif"), "pion"),
    CatalogFlower(4, "Eustoma", 800, ("Zərif", "Minimal", "Yumşaq"), "eustoma"),
    CatalogFlower(5, "Qladiolus", 700, ("Dramatik", "Parlaq", "Klassik"), "qladiolus"),
    CatalogFlower(6, "Zambaq", 800, ("Klassik", "Zərif", "Yumşaq"), "zambaq"),
    CatalogFlower(7, "Yasəmən", 400, ("Yumşaq", "Pastel", "Romantik"), "yasemen"),
    CatalogFlower(8, "Gerbera", 500, ("Parlaq", "Minimal", "Yumşaq"), "gerbera"),
    CatalogFlower(9, "Xrizantema", 900, ("Klassik", "Dramatik", "Parlaq"), "xrizantema"),
    CatalogFlower(10, "Iris", 500, ("Zərif", "Dramatik", "Minimal"), "iris"),
    CatalogFlower(11, "Hortensiya", 500, ("Pastel", "Yumşaq", "Romantik"), "hortensiya"),
    CatalogFlower(12, "Papatya", 500, ("Minimal", "Yumşaq", "Parlaq"), "papatya"),
    CatalogFlower(13, "Alstromeriya", 600, ("Parlaq", "Zərif", "Klassik"), "alstromeriya"),
    CatalogFlower(14, "Orxideya", 1000, ("Dramatik", "Zərif", "Klassik"), "orxideya"),
    CatalogFlower(15, "Gipsofila", 400, ("Yumşaq", "Minimal", "Pastel"), "gipsofila"),
)
CATALOG_BY_ID = {item.id: item for item in CATALOG}

CENTRAL_FREE_THRESHOLD_MINOR = 10_000
CENTRAL_DELIVERY_MINOR = 1_000
OUTER_DELIVERY_MINOR = 2_500


@dataclass(frozen=True)
class LoyaltyLevel:
    code: str
    label: str
    minimum_minor: int
    discount_percent: int


LOYALTY_LEVELS = (
    LoyaltyLevel("silver", "SILVER", 0, 2),
    LoyaltyLevel("gold", "GOLD", 30_001, 5),
    LoyaltyLevel("platinum", "PLATINUM", 65_001, 10),
    LoyaltyLevel("diamond", "DIAMOND", 100_001, 15),
)


def delivery_fee_minor(subtotal_minor: int, zone: str) -> int:
    if zone == "central":
        return 0 if subtotal_minor >= CENTRAL_FREE_THRESHOLD_MINOR else CENTRAL_DELIVERY_MINOR
    if zone == "outer":
        return OUTER_DELIVERY_MINOR
    raise ValueError("Çatdırılma ərazisi təsdiqlənməyib")


def loyalty_for(spend_minor: int, registered: bool) -> LoyaltyLevel | None:
    if not registered:
        return None
    return max((level for level in LOYALTY_LEVELS if spend_minor >= level.minimum_minor), key=lambda level: level.minimum_minor)


def next_loyalty_level(spend_minor: int, registered: bool) -> LoyaltyLevel | None:
    floor = spend_minor if registered else -1
    return next((level for level in LOYALTY_LEVELS if level.minimum_minor > floor), None)


def calculate_quote(items: list[tuple[int, int]], delivery_zone: str, *, spend_minor: int = 0, registered: bool = False, extra_products: dict[int, tuple[str, int]] | None = None) -> dict[str, object]:
    # extra_products: təsdiqlənmiş şirkətlərin məhsulları {id: (ad, qiymət qəpiklə)}. Saytın öz gülləri CATALOG-dadır.
    extra = extra_products or {}
    quantities: dict[int, int] = {}
    for product_id, quantity in items:
        if product_id not in CATALOG_BY_ID and product_id not in extra:
            raise ValueError("Məhsul tapılmadı")
        quantities[product_id] = quantities.get(product_id, 0) + quantity
        if not 1 <= quantities[product_id] <= 99:
            raise ValueError("Bir məhsuldan 1–99 ədəd seçilə bilər")
    if not quantities:
        raise ValueError("Səbət boşdur")
    lines: list[dict[str, object]] = []
    subtotal_minor = 0
    for product_id, quantity in quantities.items():
        if product_id in CATALOG_BY_ID:
            flower = CATALOG_BY_ID[product_id]
            name, unit_minor = flower.name, flower.price_minor
        else:  # şirkət məhsulu: qiymət bazadan gəlir, brauzerdən yox
            name, unit_minor = extra[product_id]
        line_total_minor = unit_minor * quantity
        subtotal_minor += line_total_minor
        lines.append({"product_id": product_id, "name": name, "quantity": quantity, "unit_price_minor": unit_minor, "line_total_minor": line_total_minor})
    level = loyalty_for(spend_minor, registered)
    discount_percent = level.discount_percent if level else 0
    discount_minor = subtotal_minor * discount_percent // 100
    delivery_minor = delivery_fee_minor(subtotal_minor, delivery_zone)
    return {"items": lines, "subtotal_minor": subtotal_minor, "delivery_minor": delivery_minor, "discount_minor": discount_minor, "total_minor": subtotal_minor + delivery_minor - discount_minor, "loyalty_level": level.code if level else None, "loyalty_label": level.label if level else None, "discount_percent": discount_percent}
