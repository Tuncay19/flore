import unittest
from unittest.mock import patch

from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app import models, schemas
from app.database import Base
from app.migrate import ensure_columns
from app.routers import admin, companies, orders
from app.seed import seed_loyalty_tiers


class CompanyOrdersTest(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        self.addCleanup(self.engine.dispose)
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.addCleanup(self.db.close)
        seed_loyalty_tiers(self.db)

    def registration(self, **changes):
        values = {
            "company_name": "  Çiçək evi  ", "email": " Shop@example.com ", "phone": "000000",
            "address": "Bakı 12", "sector": "flowers", "password": "test-only-password",
            "document_name": "test.pdf", "document_data": "data:application/pdf;base64,JVBERi0xLjQK",
        }
        return schemas.CompanyRegisterIn(**{**values, **changes})

    def test_registration_pending_and_duplicate(self):
        data = self.registration()
        with patch.object(companies, "save_document", return_value="test.pdf") as save:
            companies.register_company(data, self.db)
            with self.assertRaises(HTTPException) as duplicate:
                companies.register_company(data, self.db)
            self.assertEqual(duplicate.exception.status_code, 409)
            save.assert_called_once()
        company = self.db.scalar(select(models.Company))
        self.assertEqual((company.name, company.status), ("Çiçək evi", "pending"))
        self.assertEqual((company.user.email, company.user.role), ("shop@example.com", "company"))

    def test_registration_validation_and_upload_failure(self):
        for fields in ({"company_name": "   "}, {"password": "ş" * 40}):
            with self.assertRaises(ValidationError):
                self.registration(**fields)
        with patch.object(companies, "save_document", side_effect=OSError), self.assertRaises(HTTPException) as failure:
            companies.register_company(self.registration(), self.db)
        self.assertEqual(failure.exception.status_code, 503)
        self.assertIsNone(self.db.scalar(select(models.User)))

    def test_buyers_admin_and_shops_have_separate_views(self):
        db = self.db
        shops = [
            models.Company(
                user=models.User(full_name="Mağaza", email=f"shop{i}@example.com", role="company"),
                name=f"Mağaza {i}", sector="flowers", phone="000000", address="Bakı 12",
                document_name="test.pdf", document_path="test.pdf", status="approved",
            ) for i in range(2)
        ]
        buyers = [models.User(full_name="Müştəri", email=f"buyer{i}@example.com") for i in range(2)]
        db.add_all(shops + buyers)
        db.flush()
        rose = models.Product(name="Qızılgül", company_id=shops[0].id, category="flowers", price=4)
        lily = models.Product(name="Zanbaq", company_id=shops[1].id, category="flowers", price=8)
        db.add_all([rose, lily])
        db.commit()

        def place(user, products):
            data = schemas.OrderIn(
                customer_name="Müştəri", phone="000000", address="Bakı 12",
                receiver_name="Alıcı", receiver_phone="000000",
                items=[{"product_id": p.id, "quantity": 2} for p in products],
            )
            return orders.create_order(data, user, db).id

        mixed = place(buyers[0], [rose, lily])
        single = place(buyers[1], [rose])
        self.assertEqual([o.id for o in orders.my_orders(buyers[0], db)], [mixed])
        self.assertEqual([o.id for o in orders.my_orders(buyers[1], db)], [single])
        self.assertEqual([o.id for o in admin.list_orders(db)], [single, mixed])
        self.assertEqual([o.id for o in admin.list_orders(db, before_id=single)], [mixed])
        self.assertEqual(companies.my_company_orders(shops[0], db, limit=1)[0].id, single)
        line = companies.my_company_orders(shops[0], db, before_id=single)[0]
        self.assertEqual([item.name for item in line.items], ["Qızılgül"])
        self.assertEqual(line.my_total, 8)
        self.assertFalse(line.can_update_status)
        with self.assertRaises(HTTPException) as forbidden:
            companies.update_company_order(
                mixed, schemas.CompanyOrderStatusIn(status="preparing"), shops[0], db
            )
        self.assertEqual(forbidden.exception.status_code, 403)
        rose.company_id = shops[1].id
        db.commit()
        self.assertEqual([o.id for o in companies.my_company_orders(shops[1], db)], [mixed])
        companies.delete_product_cascade(db, rose)
        db.commit()
        self.assertEqual([o.id for o in companies.my_company_orders(shops[0], db)], [single, mixed])
        self.assertEqual(companies.my_company_stats(shops[0], db).orders_total, 2)

    def test_legacy_lines_survive_upgrade_and_are_assigned_once(self):
        self.db.close()
        with self.engine.begin() as conn:
            models.OrderItem.__table__.drop(conn)
            conn.exec_driver_sql(
                "CREATE TABLE order_items (id INTEGER PRIMARY KEY, order_id INTEGER, product_id INTEGER, "
                "name TEXT, unit_price FLOAT, quantity INTEGER, selected_color TEXT)"
            )
            conn.exec_driver_sql(
                "INSERT INTO products (id, name, price, category, description, stock, company_id) "
                "VALUES (1, 'Gül', 4, 'flowers', '', 5, 7), (2, 'Lalə', 4, 'flowers', '', 5, NULL)"
            )
            conn.exec_driver_sql(
                "INSERT INTO order_items (order_id, product_id, name, unit_price, quantity) "
                "VALUES (1, 1, 'Gül', 4, 1), (1, 2, 'Lalə', 4, 2), (2, NULL, 'Pion', 6, 1)"
            )
        ensure_columns(self.engine)
        with self.engine.begin() as conn:
            conn.exec_driver_sql("UPDATE products SET company_id=9")
        ensure_columns(self.engine)
        lines = self.db.scalars(select(models.OrderItem).order_by(models.OrderItem.id)).all()
        self.assertEqual([line.company_id for line in lines], [7, None, None])
