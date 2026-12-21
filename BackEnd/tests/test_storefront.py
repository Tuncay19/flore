import unittest
from unittest.mock import patch

from fastapi import BackgroundTasks, HTTPException, Request
from pydantic import ValidationError
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app import models, schemas, seed
from app.database import Base
from app.deps import _session_user
from app.migrate import ensure_columns
from app.routers import stores, support
from app.security import create_access_token, verify_password


class StorefrontTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        self.addCleanup(self.engine.dispose)
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.addCleanup(self.db.close)
        self.user = models.User(email="buyer@example.com", full_name="Alıcı", password_hash="old")
        self.db.add(self.user)
        self.db.commit()
        self.request = Request({"type": "http", "client": ("127.0.0.1", 1)})
        limits = patch.object(support, "_limits", {})
        limits.start()
        self.addCleanup(limits.stop)

    def test_admin_email_alone_does_not_elevate_user(self):
        with patch.dict("os.environ", {"ADMIN_EMAIL": self.user.email, "ADMIN_PASSWORD": "new-secret"}):
            seed.seed_admin(self.db)
        self.assertFalse(self.user.is_admin)
        self.assertEqual(self.user.role, "user")

    def test_invalid_account_and_product_fields(self):
        with self.assertRaises(ValidationError):
            schemas.LoginIn(email=self.user.email, password="ə" * 37)
        with self.assertRaises(ValidationError):
            schemas.RegisterIn(full_name="  ", email=self.user.email, password="long-enough")
        with self.assertRaises(ValidationError):
            schemas.ProfileUpdate(birth_date="2999-01-01")
        with self.assertRaises(ValidationError):
            schemas.CompanyProductIn(name="   ", price=1)
        self.assertEqual(schemas.ProfileUpdate(birth_date=None).model_dump(exclude_unset=True), {"birth_date": None})

    def test_delivery_time_validation(self):
        order = {
            "items": [{"product_id": 1, "quantity": 2}], "delivery_zone": "central", "contact_name": "Ad Soyad",
            "phone": "0500000000", "recipient_name": "Alıcı", "address": "Ünvan 1",
        }
        for invalid in ["2001-03-15", "2999-02-31", "tomorrow"]:
            with self.assertRaises(ValidationError):
                schemas.OrderRequestIn(**order, delivery_date=invalid)
        with self.assertRaises(ValidationError):
            schemas.OrderRequestIn(**order, delivery_slot="unknown")
        date = schemas.baku_today().isoformat()
        self.assertEqual(schemas.OrderRequestIn(**order, delivery_date=date).delivery_date, date)

    def test_bouquet_responses_no_longer_require_images(self):
        for schema in [schemas.BouquetPlanOut, schemas.BouquetPlanVersionOut]:
            self.assertNotIn("preview_url", schema.model_fields)
            self.assertNotIn("provider_status", schema.model_fields)

    def test_quarantine_preserves_real_products_and_admin_records(self):
        self.db.add_all([
            models.Product(id=16, name="qirmizi gul buketi", description="kjuhygt", price=25, category="flowers"),
            models.Product(id=17, name="qirmizi gul buketi", description="Qızılgül", price=25, category="flowers"),
        ])
        self.db.commit()
        ensure_columns(self.engine)
        ensure_columns(self.engine)
        self.assertEqual([item.id for item in stores.catalog_products(self.db)], [17])
        self.assertEqual(len(stores.admin_products(self.db)), 2)

    def send(self):
        data = support.ResetRequest(email=self.user.email)
        tasks = BackgroundTasks()
        with patch.object(support, "mail_config", return_value={}):
            response = support.forgot_password(data, self.request, tasks, self.db)
            self.assertEqual(len(tasks.tasks), 1)
            delivery = tasks.tasks[0]
            self.assertIs(delivery.func, support.send_code)
            self.assertEqual(delivery.args[1], self.user.email)
            code = delivery.args[2]
        self.assertNotIn(code, response.message)
        self.assertNotEqual(code, self.db.get(models.PasswordReset, self.user.id).digest)
        return support.ResetConfirm(email=data.email, code=code, password="test-replacement")

    def test_code_once_only_and_old_sessions_expire(self):
        token = create_access_token(self.user.id)
        self.assertEqual(_session_user(token, self.db).id, self.user.id)
        data = self.send()
        support.reset_password(data, self.request, self.db)
        self.assertTrue(verify_password(data.password, self.user.password_hash))
        with self.assertRaises(HTTPException):
            support.reset_password(data, self.request, self.db)
        with self.assertRaises(HTTPException):
            _session_user(token, self.db)
        renewed = create_access_token(self.user.id, self.user.session_version)
        self.assertEqual(_session_user(renewed, self.db).id, self.user.id)

    def test_expired_and_exhausted_codes_cannot_reset(self):
        data = self.send()
        self.db.get(models.PasswordReset, self.user.id).expires_at = 0
        self.db.commit()
        with self.assertRaises(HTTPException):
            support.reset_password(data, self.request, self.db)
        data = self.send()
        wrong = data.model_copy(update={"code": "11111111" if data.code != "11111111" else "22222222"})
        for attempt in [wrong] * 5 + [data]:
            with self.assertRaises(HTTPException):
                support.reset_password(attempt, self.request, self.db)
        self.assertEqual(self.user.password_hash, "old")

    def test_mail_unavailable_does_not_report_success(self):
        with patch.dict("os.environ", {"SMTP_HOST": ""}), self.assertRaises(HTTPException) as error:
            support.forgot_password(
                support.ResetRequest(email=self.user.email), self.request, BackgroundTasks(), self.db
            )
        self.assertEqual(error.exception.status_code, 503)
        self.assertIsNone(self.db.scalar(select(models.PasswordReset)))

    def test_contact_reaches_inbox(self):
        data = support.ContactIn(name="Alıcı", phone="000000", message="Çatdırılma ilə bağlı sual")
        support.contact(data, self.request, self.db)
        self.assertEqual([item.message for item in support.messages(self.db)], [data.message])
