from decimal import Decimal
from fractions import Fraction
from typing import Literal

import pytest

from app.schemas.recipe import IngredientDraft
from app.services.ingredient_scaling import get_scalable_quantity, scale_ingredient


def test_scalable_quantity_uses_exact_notation_without_mutating_ingredient() -> None:
    ingredient = IngredientDraft(
        position=1,
        original_text="1/3 cup flour",
        quantity=Decimal("0.333"),
        quantity_text="1/3",
        unit="cup",
        name="flour",
        parse_status="parsed",
    )
    before = ingredient.model_dump()

    assert get_scalable_quantity(ingredient) == Fraction(1, 3)
    assert ingredient.model_dump() == before


@pytest.mark.parametrize("parse_status", ["unparsed", "partial", "unknown", ""])
def test_scalable_quantity_rejects_other_parse_statuses(parse_status: str) -> None:
    ingredient = IngredientDraft(
        position=1,
        original_text="2 cups flour",
        quantity_text="2",
        parse_status=parse_status,
    )

    assert get_scalable_quantity(ingredient) is None


def test_scalable_quantity_respects_scale_lock() -> None:
    ingredient = IngredientDraft(
        position=1,
        original_text="2 cups flour",
        quantity_text="2",
        parse_status="parsed",
        scale_locked=True,
    )

    assert get_scalable_quantity(ingredient) is None


@pytest.mark.parametrize("quantity_text", [None, "", "  ", "0", "1/0", "1-2", "one"])
def test_scalable_quantity_does_not_fall_back_to_stored_quantity(
    quantity_text: str | None,
) -> None:
    ingredient = IngredientDraft(
        position=1,
        original_text="2 cups flour",
        quantity=Decimal("2.000"),
        quantity_text=quantity_text,
        parse_status="parsed",
    )

    assert get_scalable_quantity(ingredient) is None


@pytest.mark.parametrize("is_optional", [False, True])
def test_scalable_quantity_allows_optional_and_unitless_ingredients(is_optional: bool) -> None:
    ingredient = IngredientDraft(
        position=1,
        original_text="1 1/2 onions",
        quantity_text="1 1/2",
        name="onions",
        unit=None,
        parse_status="parsed",
        is_optional=is_optional,
    )

    assert get_scalable_quantity(ingredient) == Fraction(3, 2)


@pytest.fixture
def parsed_ingredient() -> IngredientDraft:
    return IngredientDraft(
        position=1,
        original_text="  1/3 cups Carrots, diced  ",
        quantity=Decimal("0.333"),
        quantity_text="1/3",
        unit="cup",
        name="Carrots",
        preparation_note="diced",
        parse_status="parsed",
    )


@pytest.mark.parametrize(
    ("multiplier", "expected"),
    [
        (1, "  1/3 cups Carrots, diced  "),
        (2, "2/3 cup Carrots, diced"),
        (3, "1 cup Carrots, diced"),
    ],
)
def test_scale_ingredient_preserves_base_text_and_uses_exact_quantity(
    parsed_ingredient: IngredientDraft, multiplier: Literal[1, 2, 3], expected: str
) -> None:
    before = parsed_ingredient.model_dump()

    assert scale_ingredient(parsed_ingredient, multiplier) == expected
    assert parsed_ingredient.model_dump() == before


@pytest.mark.parametrize(
    ("quantity_text", "expected"),
    [("2", "6 onions"), ("0.5", "1 1/2 onions"), ("1 1/2", "4 1/2 onions")],
)
def test_scale_ingredient_formats_unitless_optional_ingredients(
    quantity_text: str, expected: str
) -> None:
    ingredient = IngredientDraft(
        position=1,
        original_text=f"{quantity_text} onions",
        quantity_text=quantity_text,
        name="onions",
        is_optional=True,
        parse_status="parsed",
    )

    assert scale_ingredient(ingredient, 3) == expected


@pytest.mark.parametrize(
    ("parse_status", "scale_locked", "quantity_text"),
    [
        ("unparsed", False, "1/3"),
        ("partial", False, "1/3"),
        ("parsed", True, "1/3"),
        ("parsed", False, None),
        ("parsed", False, "1/0"),
    ],
)
def test_scale_ingredient_preserves_ineligible_original_text(
    parsed_ingredient: IngredientDraft,
    parse_status: str,
    scale_locked: bool,
    quantity_text: str | None,
) -> None:
    ingredient = parsed_ingredient.model_copy(
        update={
            "parse_status": parse_status,
            "scale_locked": scale_locked,
            "quantity_text": quantity_text,
        }
    )

    assert scale_ingredient(ingredient, 3) == ingredient.original_text


@pytest.mark.parametrize("name", [None, "", "  "])
def test_scale_ingredient_preserves_original_when_name_is_missing(
    parsed_ingredient: IngredientDraft, name: str | None
) -> None:
    ingredient = parsed_ingredient.model_copy(update={"name": name})

    assert scale_ingredient(ingredient, 3) == ingredient.original_text


@pytest.mark.parametrize("preparation_note", [None, "", "  ", " diced "])
def test_scale_ingredient_trims_display_fields_and_omits_blank_parts(
    parsed_ingredient: IngredientDraft, preparation_note: str | None
) -> None:
    ingredient = parsed_ingredient.model_copy(
        update={"unit": "  ", "name": " Carrots ", "preparation_note": preparation_note}
    )
    expected = "1 Carrots, diced" if preparation_note == " diced " else "1 Carrots"

    assert scale_ingredient(ingredient, 3) == expected
