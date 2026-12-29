from decimal import Decimal

from app.schemas.recipe import RecipeUpdate
from app.services.manual_recipe_preparation import prepare_recipe_update


def test_prepare_recipe_update_preserves_omitted_ingredients() -> None:
    payload = RecipeUpdate(title="Updated title")

    result = prepare_recipe_update(payload)

    assert result.ingredients is None
    assert result.model_fields_set == {"title"}
    assert result.model_dump(exclude_unset=True) == {"title": "Updated title"}


def test_prepare_recipe_update_preserves_explicit_null_ingredients() -> None:
    payload = RecipeUpdate(ingredients=None)

    result = prepare_recipe_update(payload)

    assert result.model_fields_set == {"ingredients"}
    assert result.model_dump(exclude_unset=True) == {"ingredients": None}


def test_prepare_recipe_update_preserves_explicit_empty_ingredients() -> None:
    payload = RecipeUpdate(ingredients=[])

    result = prepare_recipe_update(payload)

    assert result.model_fields_set == {"ingredients"}
    assert result.model_dump(exclude_unset=True) == {"ingredients": []}


def test_prepare_recipe_update_parses_text_and_preserves_metadata_without_mutation() -> None:
    payload = RecipeUpdate.model_validate(
        {
            "description": None,
            "is_favorite": False,
            "prep_time_minutes": 0,
            "ingredients": [
                {
                    "position": 2,
                    "original_text": "1/3 cup flour",
                    "is_optional": True,
                    "scale_locked": True,
                },
                {"position": 5, "original_text": "salt to taste"},
                {"position": 8, "original_text": "2 cups flour", "quantity": None},
                {
                    "position": 10,
                    "original_text": "2 cups flour",
                    "quantity": "3.000",
                    "quantity_text": "3",
                    "unit": "cup",
                    "name": "reviewed flour",
                    "parse_status": "parsed",
                },
            ],
        }
    )
    assert payload.ingredients is not None
    before = payload.model_dump()
    supplied_fields = payload.model_fields_set.copy()
    ingredient_fields = [item.model_fields_set.copy() for item in payload.ingredients]

    result = prepare_recipe_update(payload)

    assert result is not payload
    assert result.ingredients is not None
    assert result.model_fields_set == supplied_fields
    assert result.model_dump(exclude_unset=True, exclude={"ingredients"}) == {
        "description": None,
        "is_favorite": False,
        "prep_time_minutes": 0,
    }
    assert [item.position for item in result.ingredients] == [2, 5, 8, 10]
    first = result.ingredients[0]
    assert first.original_text == "1/3 cup flour"
    assert first.quantity == Decimal("0.333")
    assert first.quantity_text == "1/3"
    assert first.unit == "cup"
    assert first.name == "flour"
    assert first.parse_status == "parsed"
    assert first.is_optional is True
    assert first.scale_locked is True
    assert [item.model_dump() for item in result.ingredients[1:]] == before["ingredients"][1:]
    assert payload.model_dump() == before
    assert payload.model_fields_set == supplied_fields
    assert [item.model_fields_set for item in payload.ingredients] == ingredient_fields
