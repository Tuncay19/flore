from sqlalchemy import select, func
from sqlalchemy.orm import Session
from .models import Product
from .pricing import CATALOG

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
        expected_url = expected_image_urls.get(product.name)
        if expected_url and product.image_url != expected_url:
            product.image_url = expected_url
            changed = True
    if changed:
        db.commit()
