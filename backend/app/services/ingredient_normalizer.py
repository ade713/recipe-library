from app.schemas.recipe import IngredientDraft
from app.services.ingredient_parser import parse_ingredient_line


def normalize_ingredient(ingredient_text: str, position: int) -> IngredientDraft:
    """Map conservative ingredient parsing into an editable draft row."""

    parsed_ingredient = parse_ingredient_line(ingredient_text)
    return IngredientDraft(
        position=position,
        original_text=parsed_ingredient.original_text,
        quantity=parsed_ingredient.quantity,
        quantity_text=parsed_ingredient.quantity_text,
        unit=parsed_ingredient.unit,
        name=parsed_ingredient.name,
        preparation_note=parsed_ingredient.preparation_note,
        parse_status=parsed_ingredient.parse_status,
    )
