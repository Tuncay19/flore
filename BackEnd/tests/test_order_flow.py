import unittest

from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app import loyalty, models, order_flow, schemas
from app.database import Base
from app.routers.orders import cancel_order, my_orders
from app.seed import seed_loyalty_tiers


class OrderFlowTest(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        self.db = Session(engine)
        self.addCleanup(self.db.close)
        seed_loyalty_tiers(self.db)
        self.buyer = models.User(full_name="Alıcı", email="customer@example.com")
        self.db.add(self.buyer)
        self.db.flush()

    def order(self, subtotal=30000):
        order = models.Order(
            user_id=self.buyer.id, customer_name="Alıcı", phone="000000", address="Bakı 12",
            receiver_name="Alıcı", receiver_phone="000000", subtotal=subtotal / 100,
            total=(subtotal + 1000) / 100, subtotal_minor=subtotal, delivery_minor=1000,
            total_minor=subtotal + 1000,
        )
        self.db.add(order)
        self.db.commit()
        return order

    def test_rewards_exclude_delivery_cancellations_and_refunds(self):
        first = self.order()
        second = self.order(400)
        cancelled = self.order()
        order_flow.change_status(self.db, cancelled, "cancelled")
        self.assertEqual(loyalty.completed_minor(self.db, self.buyer.id), 0)
        for state in ("preparing", "delivering", "delivered", "completed"):
            order_flow.change_status(self.db, first, state)
        self.assertEqual(loyalty.completed_minor(self.db, self.buyer.id), 30000)
        self.assertEqual(self.buyer.loyalty_level, "silver")
        for state in ("preparing", "delivering", "delivered"):
            order_flow.change_status(self.db, second, state)
        self.assertEqual(self.buyer.loyalty_level, "gold")
        order_flow.change_status(self.db, second, "refunded")
        self.assertEqual(self.buyer.loyalty_level, "silver")
        self.assertEqual(order_flow.allowed("refunded"), [])

    def test_cancellation_and_status_permissions(self):
        other = models.User(full_name="Başqa alıcı", email="other@example.com")
        self.db.add(other)
        order = self.order()
        with self.assertRaises(HTTPException) as error:
            cancel_order(order.id, other, self.db)
        self.assertEqual(error.exception.status_code, 404)
        self.assertEqual(order_flow.allowed("request", company=True), ["preparing"])
        with self.assertRaises(HTTPException) as error:
            order_flow.change_status(self.db, order, "delivered")
        self.assertEqual(error.exception.status_code, 409)
        self.assertEqual(cancel_order(order.id, self.buyer, self.db).status, "cancelled")
        with self.assertRaises(HTTPException):
            order_flow.change_status(self.db, order, "new")

    def test_order_history_keeps_florist_instructions(self):
        order = self.order()
        self.db.add(models.BouquetPlan(
            order_id=order.id, user_id=self.buyer.id, items_json="[]", plan_json="{}",
            style="Minimal", shape="Dairəvi", wrapping="Lentli", ribbon_color="Tünd bordo",
            latest_instruction="Pionları mərkəzə yerləşdir",
        ))
        self.db.commit()
        history = my_orders(self.buyer, self.db)
        self.assertEqual(history[0].bouquet.ribbon_color, "Tünd bordo")
        self.assertEqual(history[0].bouquet.latest_instruction, "Pionları mərkəzə yerləşdir")

    def test_quote_rejects_invalid_quantities(self):
        for qty in (True, 0, -1, 1.2, "3", 100):
            with self.subTest(qty=qty), self.assertRaises(ValidationError):
                schemas.QuoteItemIn(product_id=1, quantity=qty)

    def test_checkout_validates_contact_and_amount(self):
        fields = {
            "contact_name": " Aysel ", "phone": "+994 50 000 00 00", "recipient_name": "Aysel",
            "address": "Bakı 12", "delivery_zone": "central", "items": [{"product_id": 1, "quantity": 2}],
        }
        self.assertEqual(schemas.OrderRequestIn(**fields).contact_name, "Aysel")
        for bad in ({"address": "     "}, {"phone": "abcde"}, {"phone": "+ ( )"}, {"expected_total_minor": -1}):
            with self.subTest(bad=bad), self.assertRaises(ValidationError):
                schemas.OrderRequestIn(**(fields | bad))
