"""Parse ingredient text conservatively without changing its original wording."""

import re
from dataclasses import dataclass
from decimal import Decimal

from app.services.ingredient_quantity import prepare_quantity_for_storage
from app.types import DEFAULT_INGREDIENT_PARSE_STATUS, IngredientParseStatus

COUNTABLE_INGREDIENT_NAMES: frozenset[str] = frozenset(
    ["egg", "eggs", "onion", "onions", "lemon", "lemons"]
)

UNIT_ALIASES: dict[str, str] = {
    "cup": "cup",
    "cups": "cup",
    "g": "g",
    "gram": "g",
    "grams": "g",
    "kg": "kg",
    "kilogram": "kg",
    "kilograms": "kg",
    "l": "l",
    "lb": "lb",
    "lbs": "lb",
    "liter": "l",
    "liters": "l",
    "litre": "l",
    "litres": "l",
    "milliliter": "ml",
    "milliliters": "ml",
    "millilitre": "ml",
    "millilitres": "ml",
    "ml": "ml",
    "ounce": "oz",
    "ounces": "oz",
    "oz": "oz",
    "pound": "lb",
    "pounds": "lb",
    "tablespoon": "tbsp",
    "tablespoons": "tbsp",
    "tbsp": "tbsp",
    "teaspoon": "tsp",
    "teaspoons": "tsp",
    "tsp": "tsp",
}


@dataclass(frozen=True)
class ParsedIngredient:
    original_text: str
    quantity: Decimal | None = None
    quantity_text: str | None = None
    unit: str | None = None
    name: str | None = None
    preparation_note: str | None = None
    parse_status: IngredientParseStatus = DEFAULT_INGREDIENT_PARSE_STATUS


def _parse_fraction_quantity(text: str) -> Decimal | None:
    """Return a positive fraction's value, or None for unsupported/invalid text."""

    if re.fullmatch(r"[0-9]+/[0-9]+", text) is None:
        return None

    numerator, denominator = text.split("/")
    numerator_decimal = Decimal(numerator)
    denominator_decimal = Decimal(denominator)

    if denominator_decimal == 0 or numerator_decimal <= 0:
        return None

    return numerator_decimal / denominator_decimal


def _parse_leading_quantity(line: str) -> tuple[Decimal, str, str] | None:
    """Return (quantity, quantity_text, remaining_text), or None for invalid input."""

    parts = line.split(maxsplit=2)

    if len(parts) < 2:
        return None

    whole_match = re.fullmatch(r"[0-9]+", parts[0])
    fraction_match = re.fullmatch(r"[0-9]+/[0-9]+", parts[1])
    if whole_match is not None and fraction_match is not None:
        if len(parts) < 3:
            return None

        quantity_text = f"{parts[0]} {parts[1]}"

        whole_number = Decimal(parts[0])
        if whole_number <= 0:
            return None

        fraction_quantity = _parse_fraction_quantity(parts[1])
        if fraction_quantity is None or fraction_quantity >= 1:
            return None

        quantity = whole_number + fraction_quantity
        remaining_text = parts[2]
    else:
        quantity_text = parts[0]
        parsed_fraction = _parse_fraction_quantity(quantity_text)
        if parsed_fraction is None:
            if re.fullmatch(r"[0-9]*\.?[0-9]+", quantity_text) is None:
                return None

            quantity = Decimal(quantity_text)
        else:
            quantity = parsed_fraction

        remaining_text = line.split(maxsplit=1)[1]

    if quantity <= 0:
        return None

    return (quantity, quantity_text, remaining_text)


def parse_ingredient_line(line: str) -> ParsedIngredient:
    """Return extracted fields, or an unparsed result when confidence is insufficient."""

    parts = _parse_leading_quantity(line)
    if parts is None:
        return ParsedIngredient(original_text=line)

    quantity, quantity_text, remaining_text = parts

    stored_quantity = prepare_quantity_for_storage(quantity)
    if stored_quantity is None:
        return ParsedIngredient(original_text=line)

    text_parts = remaining_text.split(",", maxsplit=1)
    countable_name = text_parts[0].strip()

    if countable_name.lower() in COUNTABLE_INGREDIENT_NAMES:
        unit = None
        name = countable_name
    else:
        unit_and_name = remaining_text.split(maxsplit=1)
        if len(unit_and_name) < 2:
            return ParsedIngredient(original_text=line)

        unit, name = unit_and_name
        canonical_unit = UNIT_ALIASES.get(unit.lower())
        if canonical_unit is None:
            return ParsedIngredient(original_text=line)

        unit = canonical_unit

        name_parts = name.split(",", maxsplit=1)
        name = name_parts[0].strip()
        if not name:
            return ParsedIngredient(original_text=line)

    preparation_note = text_parts[1].strip() if len(text_parts) > 1 else None
    if preparation_note == "":
        preparation_note = None

    return ParsedIngredient(
        original_text=line,
        quantity=stored_quantity,
        quantity_text=quantity_text,
        unit=unit,
        name=name,
        preparation_note=preparation_note,
        parse_status="parsed",
    )
