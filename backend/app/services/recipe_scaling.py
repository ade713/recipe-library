"""Build read-only scaling previews from loaded recipe data."""

from typing import Literal

from app.schemas.recipe import RecipeRead
from app.schemas.scaling import RecipeIngredientScalePreview, RecipeScalePreviewResponse
from app.services.ingredient_scaling import scale_ingredient


def build_recipe_scale_preview(
    recipe: RecipeRead, multiplier: Literal[1, 2, 3]
) -> RecipeScalePreviewResponse:
    """Return ordered ingredient previews without modifying the recipe."""

    ingredient_previews = []
    for ingredient in recipe.ingredients:
        scaled_text = scale_ingredient(ingredient, multiplier)
        ingredient_preview = RecipeIngredientScalePreview(
            position=ingredient.position,
            original_text=ingredient.original_text,
            scaled_text=scaled_text,
        )
        ingredient_previews.append(ingredient_preview)

    return RecipeScalePreviewResponse(
        recipe_id=recipe.id,
        multiplier=multiplier,
        ingredients=ingredient_previews,
    )
