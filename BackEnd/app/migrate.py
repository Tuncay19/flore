"""Yüngül miqrasiya: köhnə bazada (flowershop.db) çatışmayan sütunları əlavə edir.

Base.metadata.create_all() yalnız YENİ cədvəl yaradır, mövcud cədvələ sütun əlavə etmir.
Bazanı silmədən yeni sütunların gəlməsi üçün bu funksiya main.py-də create_all-dan sonra çağırılır.
SQLite və PostgreSQL-də işləyir. Real layihədə bunun yerinə Alembic istifadə olunar.
"""
from datetime import datetime

from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine

# cədvəl -> [(sütun, SQL tipi və default)]
NEW_COLUMNS: dict[str, list[tuple[str, str]]] = {
    "users": [
        ("session_version", "INTEGER NOT NULL DEFAULT 0"),
        ("address", "VARCHAR(255)"),
        ("birth_date", "DATE"),
        ("loyalty_level", "VARCHAR(20) NOT NULL DEFAULT 'silver'"),
        ("role", "VARCHAR(20) NOT NULL DEFAULT 'user'"),
    ],
    "orders": [
        ("loyalty_level", "VARCHAR(20)"),
        ("discount_percent", "INTEGER NOT NULL DEFAULT 0"),
    ],
    "order_items": [
        ("selected_color", "VARCHAR(20)"),
    ],
    "products": [
        ("is_listed", "BOOLEAN NOT NULL DEFAULT TRUE"),
        ("company_id", "INTEGER REFERENCES companies(id)"),
    ],
}


def _columns(engine: Engine, table: str) -> set[str] | None:
    inspector = inspect(engine)  # hər dəfə təzə: DDL-dən sonra köhnə nəticə qalmasın
    if not inspector.has_table(table):
        return None
    return {c["name"] for c in inspector.get_columns(table)}


def _park_table(engine: Engine, table: str, stamp: str) -> str:
    """Uyğun gəlməyən köhnə cədvəli SİLMİR, adını dəyişib kənara qoyur (məlumat itmir)."""
    inspector = inspect(engine)
    parked = f"{table}_old_{stamp}"
    with engine.begin() as conn:
        # indekslər cədvəllə birlikdə köçür və adları yeni cədvəllə toqquşur, ona görə əvvəl silinir
        for ix in inspector.get_indexes(table):
            if ix.get("name"):
                conn.execute(text(f'DROP INDEX IF EXISTS "{ix["name"]}"'))
        conn.execute(text(f'ALTER TABLE "{table}" RENAME TO "{parked}"'))
    return parked


def _rebuild_orders_if_old(engine: Engine) -> None:
    """orders / order_items köhnə sxemlə yaradılıbsa (məs. customer_name, total sütunu yoxdur),
    kod işləmir ("no such column"). create_all mövcud cədvəli dəyişmir, ona görə köhnə cədvəllər
    orders_old_<tarix> adı ilə saxlanılır və düzgün sxemlə yenisi yaradılır.
    """
    from . import models

    # loyalty_level, discount_percent, selected_color aşağıdakı ALTER ilə əlavə olunur, burada tələb olunmur
    need_orders = {c.name for c in models.Order.__table__.columns} - {"loyalty_level", "discount_percent"}
    need_items = {c.name for c in models.OrderItem.__table__.columns} - {"selected_color", "company_id"}

    orders, items = _columns(engine, "orders"), _columns(engine, "order_items")
    bad_orders = orders is not None and not need_orders <= orders
    bad_items = items is not None and not need_items <= items
    if not (bad_orders or bad_items):
        return

    stamp = datetime.now().strftime("%Y%m%d%H%M%S")
    # order_items orders-ə bağlıdır: orders yenilənirsə items də yenilənməlidir
    if items is not None:
        _park_table(engine, "order_items", stamp)
    if bad_orders:
        _park_table(engine, "orders", stamp)
    if bad_orders:
        models.Order.__table__.create(engine)
    models.OrderItem.__table__.create(engine)


def _rebuild_cart_if_old(engine: Engine) -> None:
    """cart_items-in ilk versiyası rəngsiz idi (unikal açar: user+product). Səbət müvəqqətidir,
    ona görə köhnə cədvəli silib yenisini yaradırıq (SQLite unikal açarı dəyişməyə icazə vermir)."""
    from . import models

    inspector = inspect(engine)
    if inspector.has_table("cart_items"):
        cols = {c["name"] for c in inspector.get_columns("cart_items")}
        if "selected_color" not in cols:
            models.CartItem.__table__.drop(engine)
            models.CartItem.__table__.create(engine)


def _migrate_company_products(engine: Engine) -> None:
    """Əvvəlki versiyada şirkət məhsulları ayrı "company_products" cədvəlində idi. İndi mağazanın
    "products" cədvəlindədir; köhnə sətirlər köçürülür və köhnə cədvəl silinir."""
    if not inspect(engine).has_table("company_products"):
        return
    from fastapi import HTTPException

    from .routers.companies import (
        save_product_image,  # gec import: dövri asılılıq olmasın
    )

    with engine.begin() as conn:
        rows = conn.execute(
            text(
                "SELECT cp.name, cp.description, cp.price, cp.image, cp.company_id, c.sector "
                "FROM company_products cp JOIN companies c ON c.id = cp.company_id"
            )
        ).all()
        for name, description, price, image, company_id, sector in rows:
            path = None
            if image and image.startswith("data:"):
                try:
                    path = save_product_image(image)
                except (HTTPException, ValueError):
                    path = None  # şəkil pozulubsa məhsul şəkilsiz köçürülür
            conn.execute(
                text(
                    "INSERT INTO products (name, description, price, category, image_url, stock, company_id) "
                    "VALUES (:n, :d, :p, :c, :i, 100, :cid)"
                ),
                {"n": name, "d": description or "", "p": price, "c": sector, "i": path, "cid": company_id},
            )
        conn.execute(text("DROP TABLE company_products"))


def _retire_bouquet_image_columns(engine: Engine) -> None:
    # Köhnə provider_status sütunu NOT NULL idi və verilənlər bazasında standart
    # dəyəri yox idi. Sütun qalarsa, yeni planları saxlamaq mümkün olmayacaq.
    columns = _columns(engine, "bouquet_plans") or set()
    with engine.begin() as conn:
        for column in ("provider_status", "preview_url"):
            if column in columns:
                conn.execute(text(f"ALTER TABLE bouquet_plans DROP COLUMN {column}"))


def _record_order_sellers(engine: Engine) -> None:
    """Yalnız ilk keçiddə mövcud sifarişləri məhsulun məlum satıcısına bağla."""
    columns = _columns(engine, "order_items")
    if not columns or "company_id" in columns:
        return
    with engine.begin() as conn:
        conn.execute(text(
            "ALTER TABLE order_items ADD COLUMN company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL"
        ))
        conn.execute(text(
            "UPDATE order_items SET company_id = (SELECT company_id FROM products "
            "WHERE products.id = order_items.product_id) WHERE product_id IS NOT NULL"
        ))


def ensure_columns(engine: Engine) -> None:
    _retire_bouquet_image_columns(engine)
    _rebuild_orders_if_old(engine)
    _rebuild_cart_if_old(engine)
    inspector = inspect(engine)
    with engine.begin() as conn:
        for table, columns in NEW_COLUMNS.items():
            if not inspector.has_table(table):
                continue  # cədvəl yenidir, create_all onu tam yaradıb
            existing = {c["name"] for c in inspector.get_columns(table)}
            for name, ddl in columns:
                if name not in existing:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}"))
    _migrate_company_products(engine)  # products.company_id artıq əlavə olunub
    _record_order_sellers(engine)
    # Karantinə yalnız məlum sınaq qeydi düşür. Sifariş tarixçəsi və satıcının qeydi qalır.
    with engine.begin() as conn:
        conn.execute(text(
            "UPDATE products SET is_listed = FALSE WHERE is_listed = TRUE AND price = 25 "
            "AND lower(trim(name)) = 'qirmizi gul buketi' AND trim(description) = 'kjuhygt'"
        ))
