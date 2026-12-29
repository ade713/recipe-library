"""Prepare manually submitted recipe data before persistence."""

from app.schemas.recipe import IngredientDraft, RecipeCreate, RecipeUpdate
from app.services.ingredient_normalizer import normalize_ingredient


def prepare_manual_ingredient(ingredient: IngredientDraft) -> IngredientDraft:
    """Parse text-only input while preserving explicitly supplied metadata."""

    parsing_fields = {
        "quantity",
        "quantity_text",
        "unit",
        "name",
        "preparation_note",
        "parse_status",
    }
    supplied_fields = ingredient.model_fields_set
    if parsing_fields & supplied_fields:
        return ingredient

    normalized_ingredient = normalize_ingredient(ingredient.original_text, ingredient.position)
    normalized_ingredient.is_optional = ingredient.is_optional
    normalized_ingredient.scale_locked = ingredient.scale_locked

    return normalized_ingredient


def prepare_manual_recipe(payload: RecipeCreate) -> RecipeCreate:
    """Return a recipe payload with text-only ingredients prepared for saving."""

    manual_ingredients = list(map(prepare_manual_ingredient, payload.ingredients))
    return payload.model_copy(update={"ingredients": manual_ingredients})


def prepare_recipe_update(payload: RecipeUpdate) -> RecipeUpdate:
    """Prepare supplied ingredient rows without changing PATCH field presence."""

    if payload.ingredients is None:
        return payload

    manual_ingredients = list(map(prepare_manual_ingredient, payload.ingredients))
    return payload.model_copy(update={"ingredients": manual_ingredients})
