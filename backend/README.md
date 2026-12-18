# Backend

FastAPI backend for Recipe Library.

Returning to backend work? Start with the [backend overview](../docs/BACKEND_OVERVIEW.md)
for the architecture, request lifecycle, import pipeline, and transaction boundaries.
See the [API reference](../docs/API.md) for endpoint behavior.

## Setup

Install `uv`, then run:

```bash
uv sync --locked --extra dev
source .venv/bin/activate
cp .env.example .env
uvicorn app.main:app --reload
```

## Useful commands

```bash
python -m pytest tests -q
python -m ruff check .
python -m ruff format .
python -m mypy app
```

## Database migrations

Start PostgreSQL from the repository root:

```bash
docker compose up -d postgres
```

Then run migrations from `backend/`:

```bash
python -m alembic upgrade head
python -m alembic current
python -m alembic check
```

## API docs

Run the server and open:

```text
http://localhost:8000/docs
```

## Implemented API endpoints

```text
POST   /api/v1/auth/register
POST   /api/v1/auth/login
GET    /api/v1/auth/me

POST /api/v1/recipes
GET  /api/v1/recipes
GET  /api/v1/recipes/{recipe_id}
PATCH  /api/v1/recipes/{recipe_id}
DELETE /api/v1/recipes/{recipe_id}
```

Recipe, note, and tag endpoints require JWT bearer authentication. Database queries are scoped to the authenticated user's ownership.

## Ingredient parser foundation

`app/services/ingredient_parser.py` parses supported positive quantities with cup,
tablespoon, teaspoon, gram, kilogram, ounce, pound, milliliter, and liter units into
an immutable result. Unit aliases normalize without converting quantities; matching
is case-insensitive and accepts liter/litre spellings. Fluid ounces and attached
units such as `250g` remain unsupported. It accepts whole numbers,
decimals, fractions, and mixed numbers, preserves original text, and falls back to
unparsed fields for unsupported formats. The first comma after the unit separates
the ingredient name from its preparation note; later commas remain in the note.
Blank notes become None, while blank names leave the entire line unparsed.
This delimiter rule does not interpret preparation wording. Import normalization
now maps parser results into draft ingredients while preserving source order and
original text. Unsupported lines stay visible as unparsed rows without changing
preview status or adding warnings. Existing reviewed-import save and recipe-detail
flows preserve submitted metadata. Manual create/edit parsing and scaling are
not connected to this parser. See the [backend overview](../docs/BACKEND_OVERVIEW.md#ingredient-parsing-foundation)
for data flow and precision limitations.

Unitless parsing accepts only egg/eggs, onion/onions, and lemon/lemons, using the
same quantity formats as measured ingredients. Names match in full before the
preparation comma, case-insensitively. `1/2 lemon` and `1 1/2 onions, diced` produce
unit None; unknown units and modified names such as `large eggs` stay unparsed.
A shared leading-quantity helper keeps numeric validation consistent across paths.

The parser passes extracted quantities through `prepare_quantity_for_storage`,
which rounds to three decimal places using ROUND_HALF_UP. Nonfinite/nonpositive
values, values rounding to zero, and values exceeding 9,999,999.999 after rounding
produce an unparsed result. Quantity text remains unchanged for future exact
scaling; the helper does not write to the database or change existing API inputs.

`parse_quantity_text` in `app/services/ingredient_quantity_text.py` converts
supported positive whole, decimal, fraction, and mixed-number notation directly
to exact Fraction values. Unsupported input returns None. This separate helper
preserves precision for structured scaling through the recipe preview endpoint.
It does not apply database rounding or determine whether an ingredient may scale.

`scale_ingredient` in `app/services/ingredient_scaling.py` uses that exact quantity
only for parsed, unlocked ingredients with valid quantity text and a nonblank name.
It returns original text at 1x or when scaling is unsupported, formats other scales
from structured fields, and never mutates saved data. Optional and unitless
ingredients may scale. Unit conversion and pluralization are not performed.
The authenticated `GET /api/v1/recipes/{recipe_id}/scale-preview?multiplier=2`
endpoint loads the current user's recipe and exposes ordered original/scaled
ingredient text. The multiplier defaults to 1 and is limited to integers 1–3.
Missing or unowned recipes return 404. Previewing never saves changes. The older
line-preview endpoint remains separate; mobile controls are not connected yet.
See [API documentation](../docs/API.md#recipe-scaling-preview) for the response contract.

Run focused checks from `backend`:

```bash
.venv/bin/pytest tests/test_ingredient_parser.py tests/test_ingredient_quantity.py tests/test_ingredient_quantity_text.py -q
.venv/bin/ruff check app/services/ingredient_parser.py tests/test_ingredient_parser.py
.venv/bin/mypy app/services/ingredient_parser.py app/services/ingredient_quantity.py app/services/ingredient_quantity_text.py
```

Structured scaling checks:

```bash
.venv/bin/pytest tests/test_ingredient_scaling.py tests/test_ingredient_quantity_text.py tests/test_scaling.py -q
.venv/bin/ruff check app/services/ingredient_scaling.py tests/test_ingredient_scaling.py
.venv/bin/ruff format --check app/services/ingredient_scaling.py tests/test_ingredient_scaling.py
.venv/bin/mypy app/services/ingredient_scaling.py
```

Recipe scaling preview checks:

```bash
.venv/bin/pytest tests/test_recipe_scaling.py tests/test_recipe_scale_preview.py -q
.venv/bin/ruff check app/api/routes/recipes.py app/schemas/scaling.py app/services/recipe_scaling.py tests/test_recipe_scaling.py tests/test_recipe_scale_preview.py
.venv/bin/mypy app/api/routes/recipes.py app/schemas/scaling.py app/services/recipe_scaling.py
```
