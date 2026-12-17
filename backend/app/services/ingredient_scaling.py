"""Scale eligible structured ingredients without changing saved data."""

from fractions import Fraction
from typing import Literal

from app.schemas.recipe import IngredientDraft
from app.services.ingredient_quantity_text import parse_quantity_text
from app.services.scaling import format_quantity


def get_scalable_quantity(ingredient: IngredientDraft) -> Fraction | None:
    """Return an exact quantity when scaling is allowed, otherwise None."""

    if ingredient.parse_status != "parsed":
        return None

    if ingredient.scale_locked or ingredient.quantity_text is None:
        return None

    return parse_quantity_text(ingredient.quantity_text)


def scale_ingredient(ingredient: IngredientDraft, multiplier: Literal[1, 2, 3]) -> str:
    """Return display text at the requested scale without mutating the ingredient."""

    if multiplier == 1:
        return ingredient.original_text

    scalable_quantity = get_scalable_quantity(ingredient)
    if scalable_quantity is None:
        return ingredient.original_text

    if ingredient.name is None or ingredient.name.strip() == "":
        return ingredient.original_text

    scaled_quantity = scalable_quantity * multiplier
    formatted_quantity = format_quantity(scaled_quantity)
    unit = ingredient.unit.strip() if ingredient.unit is not None else ""
    name = ingredient.name.strip()
    ingredient_text = (
        f"{formatted_quantity} {unit} {name}" if unit != "" else f"{formatted_quantity} {name}"
    )

    preparation_note = (
        ingredient.preparation_note.strip() if ingredient.preparation_note is not None else ""
    )
    ingredient_text = (
        f"{ingredient_text}, {preparation_note}" if preparation_note != "" else ingredient_text
    )

    return ingredient_text
