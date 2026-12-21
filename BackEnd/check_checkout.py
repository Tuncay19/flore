"""Müştərinin sifarişini təcrid olunmuş bazada HTTP vasitəsilə yoxlayır."""
import os
import secrets
from pathlib import Path
from tempfile import TemporaryDirectory

from fastapi.testclient import TestClient


def check(client: TestClient) -> None:
    account = {
        "full_name": "Sınaq Müştəri", "email": "checkout@example.com",
        "password": secrets.token_urlsafe(24),
    }
    registered = client.post("/auth/register", json=account)
    assert registered.is_success, registered.status_code
    login = client.post("/auth/login", json={"email": account["email"], "password": account["password"]})
    assert login.is_success
    token = login.json()["access_token"]
    auth = {"Authorization": f"Bearer {token}"}
    assert client.get("/admin/orders", headers=auth).status_code == 403
    assert client.get("/orders").status_code == 401
    items = [{"product_id": pid, "quantity": qty} for pid, qty in ((1, 5), (3, 3), (15, 4))]
    plan = client.post("/bouquet-plans", json={"items": items, "wrapping": "Lentli"}, headers=auth)
    assert plan.status_code == 201
    path = "/bouquet-plans/" + plan.json()["id"]
    assert client.get(path).status_code == 403
    saved = client.post(path + "/save", headers=auth)
    assert saved.status_code == 201
    instruction = {"instruction": "Pionları mərkəzə yerləşdir"}
    refined = client.post(path + "/refine", json=instruction, headers=auth)
    assert refined.json()["plan"]["focal_flower"] == "Pion"
    original = client.post(f"{path}/versions/{saved.json()['id']}/restore", headers=auth)
    assert original.json()["plan"]["focal_flower"] == plan.json()["plan"]["focal_flower"]
    assert client.post(path + "/refine", json=instruction, headers=auth).is_success
    quote_in = {"items": items, "delivery_zone": "central"}
    quote = client.post("/pricing/quote", json=quote_in, headers=auth).json()
    assert [quote[k] for k in ("subtotal_minor", "discount_minor", "delivery_minor", "total_minor")] == [
        5400, 108, 1000, 6292,
    ]
    payload = {
        **quote_in, "expected_total_minor": 6292, "bouquet_plan_id": plan.json()["id"],
        "contact_name": "Sınaq Müştəri", "phone": "+994 50 000 00 00", "recipient_name": "Alıcı",
        "address": "Bakı 12", "card_style": "night", "note": "Ad gününüz mübarək!",
        "delivery_slot": "13:00–16:00",
    }
    for change in ({"expected_total_minor": 1}, {"items": items[:1], "expected_total_minor": None}):
        assert client.post("/orders/request", json=payload | change, headers=auth).status_code == 409
    assert client.get("/orders", headers=auth).json() == []
    receipt = client.post("/orders/request", json=payload, headers=auth)
    assert receipt.status_code == 201
    assert client.post("/orders/request", json=payload, headers=auth).status_code == 409
    history = client.get("/orders", headers=auth).json()
    assert len(history) == 1
    order = history[0]
    assert order["id"] == receipt.json()["id"] and order["total"] == 62.92
    assert order["bouquet"]["latest_instruction"] == instruction["instruction"]
    assert order["card_style"] == "night" and order["note"] == payload["note"]
    assert {x["name"]: x["quantity"] for x in order["items"]} == {"Qızılgül": 5, "Pion": 3, "Gipsofila": 4}
    cancelled = client.post(f"/orders/{order['id']}/cancel", headers=auth)
    assert cancelled.json()["status"] == "cancelled"
    assert client.get("/loyalty/me", headers=auth).json()["completed_spend_minor"] == 0
    print("Checkout, access, plan versions, price checks, history and cancellation passed.")


def main() -> None:
    if not __debug__:
        raise RuntimeError("Run without -O so assertions are active.")
    with TemporaryDirectory() as folder:
        root = Path(folder)
        os.environ.update(
            DATABASE_URL="sqlite:///" + (root / "test.sqlite").as_posix(),
            ADMIN_EMAIL="", ADMIN_PASSWORD="", SECRET_KEY=secrets.token_urlsafe(48),
        )
        # Verilənlər bazası və ilkin qeydlər tətbiqin ilk idxalı zamanı qurulur.
        from app.routers import companies

        companies.PRODUCT_IMG_DIR = root / "products"
        companies.UPLOAD_DIR = root / "documents"
        from app.database import engine
        from app.main import app

        try:
            with TestClient(app) as client:
                check(client)
        finally:
            engine.dispose()


if __name__ == "__main__":
    main()
