from decimal import Decimal

import pytest

from app.services.recipe_normalizer import normalize_recipe_draft
from app.services.recipe_parser import ParsedRecipe


def test_normalize_recipe_draft_maps_parsed_recipe_to_editable_draft() -> None:
    parsed_recipe = ParsedRecipe(
        title="Tomato Soup",
        ingredients=("2 cans tomatoes", "1 cup vegetable stock"),
        instructions=("Combine ingredients.", "Simmer for 20 minutes."),
        source_url="https://recipes.example.com/tomato-soup",
        warnings=("Author was not provided by the source.",),
        description="A quick pantry soup.",
        image_url="https://recipes.example.com/soup.jpg",
        author=None,
        site_name="Example Kitchen",
        prep_time_minutes=10,
        cook_time_minutes=20,
        total_time_minutes=30,
        yields_text=None,
    )

    result = normalize_recipe_draft(parsed_recipe)

    assert result.warnings == parsed_recipe.warnings
    assert result.draft.title == "Tomato Soup"
    assert result.draft.description == "A quick pantry soup."
    assert str(result.draft.source_url) == parsed_recipe.source_url
    assert result.draft.source_domain == "recipes.example.com"
    assert result.draft.source_site_name == "Example Kitchen"
    assert result.draft.source_author is None
    assert str(result.draft.image_url) == "https://recipes.example.com/soup.jpg"
    assert result.draft.prep_time_minutes == 10
    assert result.draft.cook_time_minutes == 20
    assert result.draft.total_time_minutes == 30
    assert [ingredient.model_dump() for ingredient in result.draft.ingredients] == [
        {
            "position": 1,
            "original_text": "2 cans tomatoes",
            "quantity": None,
            "quantity_text": None,
            "unit": None,
            "name": None,
            "preparation_note": None,
            "is_optional": False,
            "scale_locked": False,
            "parse_status": "unparsed",
        },
        {
            "position": 2,
            "original_text": "1 cup vegetable stock",
            "quantity": Decimal("1.000"),
            "quantity_text": "1",
            "unit": "cup",
            "name": "vegetable stock",
            "preparation_note": None,
            "is_optional": False,
            "scale_locked": False,
            "parse_status": "parsed",
        },
    ]
    assert [step.model_dump() for step in result.draft.steps] == [
        {
            "position": 1,
            "instruction": "Combine ingredients.",
            "section_title": None,
        },
        {
            "position": 2,
            "instruction": "Simmer for 20 minutes.",
            "section_title": None,
        },
    ]
    assert result.draft.base_servings is None
    assert result.draft.servings_unit is None
    assert result.draft.tags == []
    assert result.draft.tips == []


def test_normalize_recipe_draft_allows_missing_image_url() -> None:
    parsed_recipe = ParsedRecipe(
        title="Family Soup",
        ingredients=(),
        instructions=(),
        source_url="https://example.com/family-soup",
        warnings=(),
        description=None,
        image_url=None,
        author=None,
        site_name=None,
        prep_time_minutes=None,
        cook_time_minutes=None,
        total_time_minutes=None,
        yields_text=None,
    )

    result = normalize_recipe_draft(parsed_recipe)

    assert result.draft.image_url is None


@pytest.mark.parametrize(
    ("yields_text", "expected_servings", "expected_unit"),
    [
        ("4 servings", Decimal("4"), "servings"),
        ("Serves 6", Decimal("6"), "servings"),
        ("12 cookies", Decimal("12"), "cookies"),
    ],
)
def test_normalize_recipe_draft_parses_clear_yield_text(
    yields_text: str,
    expected_servings: Decimal,
    expected_unit: str,
) -> None:
    parsed_recipe = ParsedRecipe(
        title="Test Recipe",
        ingredients=(),
        instructions=(),
        source_url="https://example.com/recipe",
        warnings=(),
        description=None,
        image_url=None,
        author=None,
        site_name=None,
        prep_time_minutes=None,
        cook_time_minutes=None,
        total_time_minutes=None,
        yields_text=yields_text,
    )

    result = normalize_recipe_draft(parsed_recipe)

    assert result.draft.base_servings == expected_servings
    assert result.draft.servings_unit == expected_unit
    assert result.warnings == ()


def test_normalize_recipe_draft_warns_on_unclear_yield_text() -> None:
    parsed_recipe = ParsedRecipe(
        title="Test Recipe",
        ingredients=(),
        instructions=(),
        source_url="https://example.com/recipe",
        warnings=("Author was not provided by the source.",),
        description=None,
        image_url=None,
        author=None,
        site_name=None,
        prep_time_minutes=None,
        cook_time_minutes=None,
        total_time_minutes=None,
        yields_text="about four bowls",
    )

    result = normalize_recipe_draft(parsed_recipe)

    assert result.draft.base_servings is None
    assert result.draft.servings_unit is None
    assert result.warnings == (
        "Author was not provided by the source.",
        "Yield information could not be parsed: about four bowls",
    )


def test_normalize_recipe_draft_warns_and_discards_invalid_image_url() -> None:
    parsed_recipe = ParsedRecipe(
        title="Test Recipe",
        ingredients=(),
        instructions=(),
        source_url="https://example.com/recipe",
        warnings=("Author was not provided by the source.",),
        description=None,
        image_url="not-an-image-url",
        author=None,
        site_name=None,
        prep_time_minutes=None,
        cook_time_minutes=None,
        total_time_minutes=None,
        yields_text=None,
    )

    result = normalize_recipe_draft(parsed_recipe)

    assert result.draft.image_url is None
    assert str(result.draft.source_url) == parsed_recipe.source_url
    assert result.warnings == (
        "Author was not provided by the source.",
        "Image URL could not be validated: not-an-image-url",
    )


def test_normalization_preserves_order_text_and_fallback_with_structured_ingredients() -> None:
    lines = (
        "  1/3 cups carrots, diced  ",
        "1 1/2 onions, sliced",
        "salt to taste",
        "0.0004 tsp pepper",
    )
    parsed_recipe = ParsedRecipe(
        title="Vegetable Soup",
        ingredients=lines,
        instructions=("Combine and simmer.",),
        source_url="https://example.com/soup",
        warnings=("Source author unavailable.",),
        description=None,
        image_url=None,
        author=None,
        site_name=None,
        prep_time_minutes=None,
        cook_time_minutes=None,
        total_time_minutes=None,
        yields_text=None,
    )

    result = normalize_recipe_draft(parsed_recipe)
    ingredients = result.draft.ingredients

    assert [item.original_text for item in ingredients] == list(lines)
    assert [item.position for item in ingredients] == [1, 2, 3, 4]
    assert result.warnings == parsed_recipe.warnings
    assert all(item.is_optional is False and item.scale_locked is False for item in ingredients)

    measured, countable, unsupported, too_small = ingredients
    assert measured.quantity == Decimal("0.333")
    assert measured.quantity_text == "1/3"
    assert measured.unit == "cup"
    assert measured.name == "carrots"
    assert measured.preparation_note == "diced"
    assert measured.parse_status == "parsed"

    assert countable.quantity == Decimal("1.500")
    assert countable.quantity_text == "1 1/2"
    assert countable.unit is None
    assert countable.name == "onions"
    assert countable.preparation_note == "sliced"
    assert countable.parse_status == "parsed"

    for item in (unsupported, too_small):
        assert item.quantity is None
        assert item.quantity_text is None
        assert item.unit is None
        assert item.name is None
        assert item.preparation_note is None
        assert item.parse_status == "unparsed"
