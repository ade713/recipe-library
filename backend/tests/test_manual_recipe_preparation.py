from decimal import Decimal

import pytest

from app.schemas.recipe import IngredientDraft, RecipeCreate
from app.services.manual_recipe_preparation import prepare_manual_ingredient, prepare_manual_recipe


def test_prepare_manual_ingredient_parses_text_only_input_without_mutation() -> None:
    ingredient = IngredientDraft(position=4, original_text="1/3 cup flour, sifted")
    before = ingredient.model_dump()
    supplied_fields = ingredient.model_fields_set.copy()

    result = prepare_manual_ingredient(ingredient)

    assert result.model_dump() == {
        "position": 4,
        "original_text": "1/3 cup flour, sifted",
        "quantity": Decimal("0.333"),
        "quantity_text": "1/3",
        "unit": "cup",
        "name": "flour",
        "preparation_note": "sifted",
        "is_optional": False,
        "scale_locked": False,
        "parse_status": "parsed",
    }
    assert ingredient.model_dump() == before
    assert ingredient.model_fields_set == supplied_fields


def test_prepare_manual_ingredient_keeps_unsupported_text() -> None:
    ingredient = IngredientDraft(position=2, original_text="salt to taste")

    result = prepare_manual_ingredient(ingredient)

    assert result.model_dump() == ingredient.model_dump()
    assert result.parse_status == "unparsed"


@pytest.mark.parametrize("is_optional, scale_locked", [(True, False), (False, True), (True, True)])
def test_prepare_manual_ingredient_preserves_flags(is_optional: bool, scale_locked: bool) -> None:
    ingredient = IngredientDraft(
        position=3,
        original_text="2 cups flour",
        is_optional=is_optional,
        scale_locked=scale_locked,
    )

    result = prepare_manual_ingredient(ingredient)

    assert result.parse_status == "parsed"
    assert result.quantity == Decimal("2.000")
    assert result.is_optional is is_optional
    assert result.scale_locked is scale_locked
    assert ingredient.parse_status == "unparsed"


@pytest.mark.parametrize(
    "metadata",
    [
        {"quantity": None},
        {"quantity_text": None},
        {"unit": None},
        {"name": None},
        {"preparation_note": None},
        {"parse_status": "unparsed"},
    ],
)
def test_prepare_manual_ingredient_preserves_explicit_metadata_defaults(
    metadata: dict[str, str | None],
) -> None:
    ingredient = IngredientDraft.model_validate(
        {"position": 1, "original_text": "2 cups flour", **metadata}
    )
    before = ingredient.model_dump()

    result = prepare_manual_ingredient(ingredient)

    assert result.model_dump() == before
    assert ingredient.model_dump() == before


def test_prepare_manual_ingredient_preserves_supplied_structured_values() -> None:
    ingredient = IngredientDraft(
        position=7,
        original_text="2 cups flour",
        quantity=Decimal("3.000"),
        quantity_text="3",
        unit="cup",
        name="reviewed flour",
        preparation_note="reviewed preparation",
        parse_status="parsed",
        is_optional=True,
        scale_locked=True,
    )
    before = ingredient.model_dump()

    result = prepare_manual_ingredient(ingredient)

    assert result.model_dump() == before
    assert ingredient.model_dump() == before


def test_prepare_manual_recipe_handles_mixed_ingredients_without_changing_other_data() -> None:
    payload = RecipeCreate.model_validate(
        {
            "title": "Family bread",
            "description": "Keep this description.",
            "source_url": "https://example.com/bread",
            "base_servings": "2.5",
            "servings_unit": "loaves",
            "is_favorite": True,
            "tags": ["Baking"],
            "ingredients": [
                {"position": 2, "original_text": "1/3 cup flour"},
                {"position": 5, "original_text": "salt to taste"},
                {
                    "position": 8,
                    "original_text": "2 cups flour",
                    "parse_status": "unparsed",
                    "scale_locked": True,
                },
            ],
            "steps": [{"position": 1, "instruction": "Mix."}],
            "tips": [{"position": 1, "tip": "Rest before baking."}],
        }
    )
    before = payload.model_dump()
    supplied_fields = [ingredient.model_fields_set.copy() for ingredient in payload.ingredients]

    result = prepare_manual_recipe(payload)

    assert result is not payload
    assert result.model_dump(exclude={"ingredients"}) == payload.model_dump(exclude={"ingredients"})
    assert [ingredient.position for ingredient in result.ingredients] == [2, 5, 8]
    assert result.ingredients[0].quantity == Decimal("0.333")
    assert result.ingredients[0].quantity_text == "1/3"
    assert result.ingredients[0].parse_status == "parsed"
    assert result.ingredients[1].model_dump() == before["ingredients"][1]
    assert result.ingredients[2].model_dump() == before["ingredients"][2]
    assert payload.model_dump() == before
    assert [ingredient.model_fields_set for ingredient in payload.ingredients] == supplied_fields


def test_prepare_manual_recipe_accepts_no_ingredients() -> None:
    payload = RecipeCreate(title="Recipe without ingredients")

    result = prepare_manual_recipe(payload)

    assert result is not payload
    assert result.ingredients == []
    assert result.model_dump() == payload.model_dump()
