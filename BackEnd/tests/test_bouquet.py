import unittest

from app.bouquet import build_plan, refine_plan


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


if __name__ == "__main__":
    unittest.main()
