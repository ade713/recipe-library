"""Parse ingredient text conservatively without changing its original wording."""

import re
from dataclasses import dataclass
from decimal import Decimal

from app.types import DEFAULT_INGREDIENT_PARSE_STATUS, IngredientParseStatus

UNIT_ALIASES: dict[str, str] = {
    "cup": "cup",
    "cups": "cup",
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


def parse_ingredient_line(line: str) -> ParsedIngredient:
    """Return extracted fields, or an unparsed result when confidence is insufficient."""

    parts = line.split(maxsplit=2)

    if len(parts) < 3:
        return ParsedIngredient(original_text=line)

    quantity_text, unit, name = parts

    if re.fullmatch(r"[0-9]*\.?[0-9]+", quantity_text) is None:
        return ParsedIngredient(original_text=line)

    quantity = Decimal(quantity_text)
    if quantity <= 0:
        return ParsedIngredient(original_text=line)

    canonical_unit = UNIT_ALIASES.get(unit.lower())
    if canonical_unit is None:
        return ParsedIngredient(original_text=line)

    return ParsedIngredient(
        original_text=line,
        quantity=quantity,
        quantity_text=quantity_text,
        unit=canonical_unit,
        name=name.strip(),
        parse_status="parsed",
    )
