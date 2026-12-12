from decimal import Decimal

import pytest

from app.services.ingredient_parser import parse_ingredient_line


@pytest.mark.parametrize(
    "line",
    [
        "salt to taste",
        "0.0004 cups flour",
        "0.0004 onions, diced",
        "1/10000 cup flour",
        "1/10000 onion",
        "9999999.9995 cups flour",
        "9999999.9995 onions",
        "10000000 cups flour",
        "10000000 onions",
        "a pinch of pepper",
        "1-2 cloves garlic",
        "one 14-ounce can tomatoes",
        "  optional parsley\n",
        "",
        "   ",
        "2",
        "2 cups",
        "2 cups   ",
        "0 cups flour",
        "-2 cups flour",
        "2 scoops flour",
        "2 14-ounce cans tomatoes",
        "0.0 cups flour",
        "-0.5 cups flour",
        "+2 cups flour",
        "1.2.3 cups flour",
        "1. cups flour",
        ". cups flour",
        "1e2 cups flour",
        "NaN cups flour",
        "Infinity cups flour",
        "1,5 cups flour",
        "٢ cups flour",
        "² cups flour",
        "0.5 scoops flour",
        "1/0 cup flour",
        "0/0 cup flour",
        "0/2 cup flour",
        "-1/2 cup flour",
        "1/-2 cup flour",
        "1//2 cup flour",
        "1/2/3 cup flour",
        "1/ cup flour",
        "/2 cup flour",
        "1.5/2 cup flour",
        "1/2.5 cup flour",
        "١/٢ cup flour",
        "1/2 scoop flour",
        "1 1/0 cups flour",
        "1 0/2 cups flour",
        "1 2/2 cups flour",
        "1 3/2 cups flour",
        "0 1/2 cups flour",
        "-1 1/2 cups flour",
        "1.5 1/2 cups flour",
        "1 -1/2 cups flour",
        "1 1/2 cups",
        "1 1/2 scoops flour",
        "2 fl oz milk",
        "2 fluid ounces milk",
        "250g flour",
        "2 cups , finely chopped",
        "2 cups ,",
        "2 scoops carrots, chopped",
        "carrots, chopped",
        "0 eggs",
        "0.0 onions",
        "1/0 lemon",
        "0/2 onion",
        "1 1/0 onions",
        "1 3/2 onions",
        "0 1/2 onions",
        "-1/2 lemon",
        "1e2 eggs",
        "1/2 scoop flour",
        "1 1/2 large eggs",
        "-2 eggs",
        "2 eggs flour",
        "2 scoops eggs",
        "2 large eggs",
        "2 apples",
        "eggs",
    ],
)
def test_preserves_unsupported_text_without_guessing_fields(line: str) -> None:
    result = parse_ingredient_line(line)

    assert result.original_text == line
    assert result.parse_status == "unparsed"
    assert result.quantity is None
    assert result.quantity_text is None
    assert result.unit is None
    assert result.name is None
    assert result.preparation_note is None


@pytest.mark.parametrize(
    ("line", "quantity_text", "unit", "name"),
    [
        ("2 cups flour", "2", "cup", "flour"),
        ("1 cup rice", "1", "cup", "rice"),
        ("3 tbsp olive oil", "3", "tbsp", "olive oil"),
        ("1 tablespoon olive oil", "1", "tbsp", "olive oil"),
        ("2 tablespoons sugar", "2", "tbsp", "sugar"),
        ("2 tsp salt", "2", "tsp", "salt"),
        ("1 teaspoon salt", "1", "tsp", "salt"),
        ("2 teaspoons sugar", "2", "tsp", "sugar"),
        ("  2 CUPS Brown Rice  ", "2", "cup", "Brown Rice"),
    ],
)
def test_parses_whole_quantity_with_known_unit(
    line: str, quantity_text: str, unit: str, name: str
) -> None:
    result = parse_ingredient_line(line)

    assert result.original_text == line
    assert result.quantity == Decimal(quantity_text)
    assert result.quantity_text == quantity_text
    assert result.unit == unit
    assert result.name == name
    assert result.preparation_note is None
    assert result.parse_status == "parsed"


@pytest.mark.parametrize(
    ("line", "quantity_text", "expected_quantity", "unit", "name"),
    [
        ("1.5 cups flour", "1.5", Decimal("1.5"), "cup", "flour"),
        ("0.25 tsp salt", "0.25", Decimal("0.25"), "tsp", "salt"),
        (".5 tablespoon olive oil", ".5", Decimal("0.5"), "tbsp", "olive oil"),
        ("2.00 cups rice", "2.00", Decimal("2"), "cup", "rice"),
        ("  0.1 CUPS Brown Rice  ", "0.1", Decimal("0.1"), "cup", "Brown Rice"),
        ("0.5 kilograms potatoes", "0.5", Decimal("0.5"), "kg", "potatoes"),
    ],
)
def test_parses_decimal_quantity_without_losing_original_notation(
    line: str, quantity_text: str, expected_quantity: Decimal, unit: str, name: str
) -> None:
    result = parse_ingredient_line(line)

    assert result.original_text == line
    assert result.quantity == expected_quantity
    assert result.quantity_text == quantity_text
    assert result.unit == unit
    assert result.name == name
    assert result.preparation_note is None
    assert result.parse_status == "parsed"


@pytest.mark.parametrize(
    ("line", "quantity_text", "expected_quantity", "unit", "name"),
    [
        ("1/2 cup rice", "1/2", Decimal("0.5"), "cup", "rice"),
        ("3/4 cups flour", "3/4", Decimal("0.75"), "cup", "flour"),
        ("1/8 tsp salt", "1/8", Decimal("0.125"), "tsp", "salt"),
        ("3/2 tablespoons olive oil", "3/2", Decimal("1.5"), "tbsp", "olive oil"),
        ("  2/4 CUP Brown Rice  ", "2/4", Decimal("0.5"), "cup", "Brown Rice"),
        ("1/2 lb butter", "1/2", Decimal("0.5"), "lb", "butter"),
    ],
)
def test_parses_fraction_quantity_without_losing_original_notation(
    line: str, quantity_text: str, expected_quantity: Decimal, unit: str, name: str
) -> None:
    result = parse_ingredient_line(line)

    assert result.original_text == line
    assert result.quantity == expected_quantity
    assert result.quantity_text == quantity_text
    assert result.unit == unit
    assert result.name == name
    assert result.preparation_note is None
    assert result.parse_status == "parsed"


@pytest.mark.parametrize(
    ("line", "quantity_text", "expected_quantity", "unit", "name"),
    [
        ("1 1/2 cups flour", "1 1/2", Decimal("1.5"), "cup", "flour"),
        ("2 3/4 tablespoons olive oil", "2 3/4", Decimal("2.75"), "tbsp", "olive oil"),
        ("1 1/8 tsp salt", "1 1/8", Decimal("1.125"), "tsp", "salt"),
        ("  2 2/4 CUPS Brown Rice  ", "2 2/4", Decimal("2.5"), "cup", "Brown Rice"),
        ("1 1/2 liters vegetable stock", "1 1/2", Decimal("1.5"), "l", "vegetable stock"),
    ],
)
def test_parses_mixed_quantity_without_losing_original_notation(
    line: str, quantity_text: str, expected_quantity: Decimal, unit: str, name: str
) -> None:
    result = parse_ingredient_line(line)

    assert result.original_text == line
    assert result.quantity == expected_quantity
    assert result.quantity_text == quantity_text
    assert result.unit == unit
    assert result.name == name
    assert result.preparation_note is None
    assert result.parse_status == "parsed"


@pytest.mark.parametrize(
    ("alias", "expected_unit"),
    [
        ("g", "g"),
        ("gram", "g"),
        ("grams", "g"),
        ("kg", "kg"),
        ("kilogram", "kg"),
        ("kilograms", "kg"),
        ("oz", "oz"),
        ("ounce", "oz"),
        ("ounces", "oz"),
        ("lb", "lb"),
        ("lbs", "lb"),
        ("pound", "lb"),
        ("pounds", "lb"),
        ("ml", "ml"),
        ("milliliter", "ml"),
        ("milliliters", "ml"),
        ("millilitre", "ml"),
        ("millilitres", "ml"),
        ("l", "l"),
        ("liter", "l"),
        ("liters", "l"),
        ("litre", "l"),
        ("litres", "l"),
        ("KG", "kg"),
        ("mL", "ml"),
        ("L", "l"),
    ],
)
def test_normalizes_mass_and_volume_units_without_converting_quantity(
    alias: str, expected_unit: str
) -> None:
    line = f"2 {alias} ingredient name"

    result = parse_ingredient_line(line)

    assert result.original_text == line
    assert result.quantity == Decimal("2")
    assert result.quantity_text == "2"
    assert result.unit == expected_unit
    assert result.name == "ingredient name"
    assert result.preparation_note is None
    assert result.parse_status == "parsed"


@pytest.mark.parametrize(
    ("line", "quantity_text", "quantity", "unit", "name", "preparation_note"),
    [
        ("2 cups carrots, finely chopped", "2", Decimal("2"), "cup", "carrots", "finely chopped"),
        (
            "1/2 lb butter, melted, then cooled",
            "1/2",
            Decimal("0.5"),
            "lb",
            "butter",
            "melted, then cooled",
        ),
        (
            "  1 1/2 CUPS Brown Rice ,  rinsed well  ",
            "1 1/2",
            Decimal("1.5"),
            "cup",
            "Brown Rice",
            "rinsed well",
        ),
        ("0.5 kg potatoes, peeled", "0.5", Decimal("0.5"), "kg", "potatoes", "peeled"),
        ("2 cups carrots,", "2", Decimal("2"), "cup", "carrots", None),
        ("2 cups carrots,   ", "2", Decimal("2"), "cup", "carrots", None),
    ],
)
def test_extracts_preparation_after_first_comma(
    line: str,
    quantity_text: str,
    quantity: Decimal,
    unit: str,
    name: str,
    preparation_note: str | None,
) -> None:
    result = parse_ingredient_line(line)

    assert result.original_text == line
    assert result.quantity == quantity
    assert result.quantity_text == quantity_text
    assert result.unit == unit
    assert result.name == name
    assert result.preparation_note == preparation_note
    assert result.parse_status == "parsed"


@pytest.mark.parametrize(
    ("line", "quantity_text", "name", "preparation_note"),
    [
        ("1 egg", "1", "egg", None),
        ("3 eggs", "3", "eggs", None),
        ("1 onion", "1", "onion", None),
        ("2 onions, diced", "2", "onions", "diced"),
        ("1 lemon", "1", "lemon", None),
        ("2 lemons, zested, then juiced", "2", "lemons", "zested, then juiced"),
        ("  2 EGGS  ", "2", "EGGS", None),
        ("2 onions,   ", "2", "onions", None),
    ],
)
def test_parses_whole_counts_only_for_supported_unitless_names(
    line: str, quantity_text: str, name: str, preparation_note: str | None
) -> None:
    result = parse_ingredient_line(line)

    assert result.original_text == line
    assert result.quantity == Decimal(quantity_text)
    assert result.quantity_text == quantity_text
    assert result.unit is None
    assert result.name == name
    assert result.preparation_note == preparation_note
    assert result.parse_status == "parsed"


@pytest.mark.parametrize(
    ("line", "quantity_text", "quantity", "name", "preparation_note"),
    [
        ("0.5 onion", "0.5", Decimal("0.5"), "onion", None),
        (".5 lemon, juiced", ".5", Decimal("0.5"), "lemon", "juiced"),
        ("1/2 lemon", "1/2", Decimal("0.5"), "lemon", None),
        ("3/2 onions", "3/2", Decimal("1.5"), "onions", None),
        ("1 1/2 onions, diced", "1 1/2", Decimal("1.5"), "onions", "diced"),
        ("  2 1/4 EGGS  ", "2 1/4", Decimal("2.25"), "EGGS", None),
    ],
)
def test_parses_nonwhole_quantities_for_supported_unitless_names(
    line: str,
    quantity_text: str,
    quantity: Decimal,
    name: str,
    preparation_note: str | None,
) -> None:
    result = parse_ingredient_line(line)

    assert result.original_text == line
    assert result.quantity == quantity
    assert result.quantity_text == quantity_text
    assert result.unit is None
    assert result.name == name
    assert result.preparation_note == preparation_note
    assert result.parse_status == "parsed"


@pytest.mark.parametrize(
    ("quantity_text", "expected"),
    [
        ("1/3", Decimal("0.333")),
        ("1 2/3", Decimal("1.667")),
        ("1.2345", Decimal("1.235")),
        ("0.0005", Decimal("0.001")),
        ("9999999.9994", Decimal("9999999.999")),
    ],
)
@pytest.mark.parametrize(
    ("remainder", "unit", "name"),
    [("cups carrots, diced", "cup", "carrots"), ("onions, diced", None, "onions")],
)
def test_prepares_quantity_for_storage_without_changing_source_notation(
    quantity_text: str, expected: Decimal, remainder: str, unit: str | None, name: str
) -> None:
    line = f"{quantity_text} {remainder}"

    result = parse_ingredient_line(line)

    assert result.original_text == line
    assert result.quantity == expected
    assert result.quantity_text == quantity_text
    assert result.unit == unit
    assert result.name == name
    assert result.preparation_note == "diced"
    assert result.parse_status == "parsed"
