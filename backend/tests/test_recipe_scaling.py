from decimal import Decimal
from typing import Literal
from uuid import UUID

import pytest

from app.schemas.recipe import IngredientDraft, RecipeRead
from app.services.recipe_scaling import build_recipe_scale_preview

RECIPE_ID = UUID("00000000-0000-0000-0000-000000000001")


@pytest.fixture
def recipe() -> RecipeRead:
    return RecipeRead(
        id=RECIPE_ID,
        title="Carrot soup",
        ingredients=[
            IngredientDraft(
                position=2,
                original_text="  1/3 cups Carrots, diced  ",
                quantity=Decimal("0.333"),
                quantity_text="1/3",
                unit="cup",
                name="Carrots",
                preparation_note="diced",
                parse_status="parsed",
            ),
            IngredientDraft(position=5, original_text="salt to taste"),
            IngredientDraft(
                position=8,
                original_text="1 tsp pepper",
                quantity_text="1",
                unit="tsp",
                name="pepper",
                parse_status="parsed",
                scale_locked=True,
            ),
        ],
    )


@pytest.mark.parametrize(
    ("multiplier", "first_scaled_text"),
    [
        (1, "  1/3 cups Carrots, diced  "),
        (2, "2/3 cup Carrots, diced"),
        (3, "1 cup Carrots, diced"),
    ],
)
def test_build_recipe_scale_preview_preserves_order_positions_and_recipe(
    recipe: RecipeRead, multiplier: Literal[1, 2, 3], first_scaled_text: str
) -> None:
    before = recipe.model_dump()

    preview = build_recipe_scale_preview(recipe, multiplier)

    assert preview.model_dump(mode="json") == {
        "recipe_id": str(RECIPE_ID),
        "multiplier": multiplier,
        "ingredients": [
            {
                "position": 2,
                "original_text": "  1/3 cups Carrots, diced  ",
                "scaled_text": first_scaled_text,
            },
            {
                "position": 5,
                "original_text": "salt to taste",
                "scaled_text": "salt to taste",
            },
            {
                "position": 8,
                "original_text": "1 tsp pepper",
                "scaled_text": "1 tsp pepper",
            },
        ],
    }
    assert recipe.model_dump() == before


def test_build_recipe_scale_preview_returns_empty_ingredients() -> None:
    recipe = RecipeRead(id=RECIPE_ID, title="Empty recipe")

    preview = build_recipe_scale_preview(recipe, 2)

    assert preview.model_dump(mode="json") == {
        "recipe_id": str(RECIPE_ID),
        "multiplier": 2,
        "ingredients": [],
    }
