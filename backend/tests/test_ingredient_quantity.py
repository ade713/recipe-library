from decimal import Decimal

import pytest

from app.services.ingredient_quantity import prepare_quantity_for_storage


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        ("2", "2.000"),
        ("0.125", "0.125"),
        ("0.3333333333333333333333333333", "0.333"),
        ("1.2344", "1.234"),
        ("1.2345", "1.235"),
        ("0.0005", "0.001"),
        ("9999999.999", "9999999.999"),
        ("9999999.9994", "9999999.999"),
    ],
)
def test_rounds_supported_quantities_to_storage_precision(value: str, expected: str) -> None:
    result = prepare_quantity_for_storage(Decimal(value))

    assert result == Decimal(expected)
    assert result is not None
    assert result.as_tuple().exponent == -3


@pytest.mark.parametrize(
    "value",
    [
        "0",
        "-1",
        "0.0004",
        "9999999.9995",
        "10000000",
        "1E+100",
        "NaN",
        "Infinity",
        "-Infinity",
    ],
)
def test_rejects_quantities_that_cannot_be_stored_safely(value: str) -> None:
    assert prepare_quantity_for_storage(Decimal(value)) is None
