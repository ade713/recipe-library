from fractions import Fraction

import pytest

from app.services.ingredient_quantity_text import parse_quantity_text


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("2", Fraction(2)),
        ("0.5", Fraction(1, 2)),
        (".125", Fraction(1, 8)),
        ("1.25", Fraction(5, 4)),
        ("0.1", Fraction(1, 10)),
        ("1/3", Fraction(1, 3)),
        ("2/4", Fraction(1, 2)),
        ("3/2", Fraction(3, 2)),
        ("  1/3\n", Fraction(1, 3)),
    ],
)
def test_parse_quantity_text_preserves_exact_single_token_values(
    text: str, expected: Fraction
) -> None:
    result = parse_quantity_text(text)

    assert isinstance(result, Fraction)
    assert result == expected


@pytest.mark.parametrize(
    "text",
    [
        "",
        "   ",
        "0",
        "0.0",
        "0/2",
        "1/0",
        "1/00",
        "-1",
        "+1",
        "1/-2",
        "1e2",
        "NaN",
        "Infinity",
        "1_000",
        "1.",
        ".",
        "1//2",
        "1/2/3",
        "1 / 2",
        "1-2",
        "½",
        "2 cups",
    ],
)
def test_parse_quantity_text_rejects_unsupported_single_token_values(text: str) -> None:
    assert parse_quantity_text(text) is None


def test_exact_third_scales_to_one_without_storage_rounding() -> None:
    quantity = parse_quantity_text("1/3")

    assert quantity is not None
    assert quantity * 3 == Fraction(1)


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("1 1/2", Fraction(3, 2)),
        ("2 2/4", Fraction(5, 2)),
        ("1 1/3", Fraction(4, 3)),
        ("  3   1/4  ", Fraction(13, 4)),
        ("1\t1/2", Fraction(3, 2)),
    ],
)
def test_parse_quantity_text_preserves_exact_mixed_numbers(text: str, expected: Fraction) -> None:
    result = parse_quantity_text(text)

    assert isinstance(result, Fraction)
    assert result == expected


@pytest.mark.parametrize(
    "text",
    [
        "0 1/2",
        "-1 1/2",
        "+1 1/2",
        "1.5 1/2",
        "1 0/2",
        "1 1/0",
        "1 1/00",
        "1 2/2",
        "1 3/2",
        "1 -1/2",
        "1 1/-2",
        "1 0.5",
        "1 2",
        "1 1/2 cups",
        "1 1/2 1/4",
        "1 1 / 2",
        "² 1/2",
    ],
)
def test_parse_quantity_text_rejects_unsupported_mixed_numbers(text: str) -> None:
    assert parse_quantity_text(text) is None
