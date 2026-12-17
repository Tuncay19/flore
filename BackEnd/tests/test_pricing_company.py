import pytest

from app.pricing import calculate_quote


def test_company_product_uses_database_price():
    quote = calculate_quote(
        [(1, 2), (500, 3)], "central",
        extra_products={500: ("Şirkət buketi", 1250)},
    )
    names = {line["product_id"]: line for line in quote["items"]}
    assert names[500]["name"] == "Şirkət buketi"
    assert names[500]["unit_price_minor"] == 1250
    assert names[500]["line_total_minor"] == 3750
    assert quote["subtotal_minor"] == 2 * 400 + 3750


def test_unknown_product_still_rejected():
    with pytest.raises(ValueError):
        calculate_quote([(999, 1)], "central", extra_products={500: ("X", 100)})


def test_company_product_not_allowed_without_lookup():
    with pytest.raises(ValueError):
        calculate_quote([(500, 1)], "central")


def test_catalog_id_wins_over_extra():
    quote = calculate_quote([(1, 1)], "central", extra_products={1: ("Saxta", 1)})
    assert quote["items"][0]["name"] == "Qızılgül"
    assert quote["items"][0]["unit_price_minor"] == 400
