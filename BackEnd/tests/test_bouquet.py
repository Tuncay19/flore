import unittest

from sqlalchemy import create_engine, inspect, text

from app.bouquet import build_plan, refine_plan
from app.migrate import _retire_bouquet_image_columns


ITEMS = [
    {"product_id": 3, "name": "Pion", "quantity": 4},
    {"product_id": 15, "name": "Gipsofila", "quantity": 2},
]


class BouquetPlanTests(unittest.TestCase):
    def test_plan_keeps_exact_selected_items_and_quantities(self):
        plan = build_plan(ITEMS, "Romantik", "Dairəvi", "Premium mat kağız")
        self.assertEqual(plan["focal_flower"], "Pion")
        self.assertIn("Seçilmiş gül növləri və miqdarları dəyişdirilmir.", plan["composition_rules"])
        self.assertIn("4 × Pion", plan["visual_direction"])
        self.assertIn("2 × Gipsofila", plan["visual_direction"])

    def test_refinement_changes_direction_without_changing_quantities(self):
        style, shape, wrapping, tone, ribbon, plan = refine_plan(
            ITEMS, "Klassik", "Dairəvi", "Sadə kağız", None, None,
            "Pionları mərkəzə yerləşdir, gipsofilanı artır, qablaşdırmanı krem rəng et və lenti tünd bordo et.",
        )
        self.assertEqual(style, "Klassik")
        self.assertEqual(shape, "Dairəvi")
        self.assertEqual(wrapping, "Lentli")
        self.assertEqual(tone, "Krem")
        self.assertEqual(ribbon, "Tünd bordo")
        self.assertEqual(plan["focal_flower"], "Pion")
        self.assertIn("Miqdar dəyişdirilmədən", plan["composition_rules"][-1])

    def test_unwrapped_plan_has_no_old_ribbon(self):
        _, _, wrapping, _, ribbon, plan = refine_plan(
            ITEMS, "Zərif", "Dairəvi", "Lentli", "Krem", "Tünd bordo", "Qablaşdırmasız olsun",
        )
        self.assertEqual(wrapping, "Qablaşdırmasız")
        self.assertIsNone(ribbon)
        self.assertNotIn("Tünd bordo", " ".join(plan["composition_rules"]))

    def test_existing_plans_survive_image_column_retirement(self):
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        with engine.begin() as db:
            db.execute(text(
                "CREATE TABLE bouquet_plans (id INTEGER PRIMARY KEY, items_json TEXT, "
                "order_id INTEGER, preview_url TEXT, provider_status TEXT NOT NULL)"
            ))
            db.execute(text(
                "INSERT INTO bouquet_plans VALUES (1, 'Pion', 7, NULL, 'disabled')"
            ))

        _retire_bouquet_image_columns(engine)
        _retire_bouquet_image_columns(engine)
        columns = {c["name"] for c in inspect(engine).get_columns("bouquet_plans")}
        self.assertEqual(columns, {"id", "items_json", "order_id"})
        with engine.begin() as db:
            db.execute(text("INSERT INTO bouquet_plans (items_json) VALUES ('Lalə')"))
            rows = db.execute(text("SELECT items_json, order_id FROM bouquet_plans ORDER BY id"))
            self.assertEqual(rows.all(), [("Pion", 7), ("Lalə", None)])


if __name__ == "__main__":
    unittest.main()
