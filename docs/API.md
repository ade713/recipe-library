# API Plan

Base path:

```text
/api/v1
```

## Health

```http
GET /health
```

## Auth

```http
POST /auth/register
POST /auth/login
POST /auth/logout
GET  /auth/me
```

Registration, login, JWT bearer authentication, and current-user lookup are implemented. Recipe, note, and tag endpoints require authentication and scope records to the current user. Logout validates the bearer token and returns 204; the client is responsible for deleting its stored token.

## Recipes

Manual recipe CRUD should be implemented before URL import.

The database-only `difficulty` column is reserved for future use. It is not exposed in recipe request/response schemas and is not an MVP feature. Cleanup retains the existing column; adding API support or removing the column requires a separately scoped change.

```http
GET    /recipes
POST   /recipes
GET    /recipes/{recipe_id}
GET    /recipes/{recipe_id}/scale-preview
PATCH  /recipes/{recipe_id}
DELETE /recipes/{recipe_id}
```

`POST /recipes` prepares text-only ingredients before saving. When quantity,
quantity_text, unit, name, preparation_note, and parse_status are all omitted,
the backend parses original_text conservatively and persists the resulting
metadata. Positions, original text, is_optional, and scale_locked are preserved;
unsupported lines remain unparsed. Supplying any parsing field, including an
explicit null or parse_status of unparsed, preserves the whole ingredient's
submitted metadata. Other recipe fields are unchanged by preparation.

`PATCH /recipes/{recipe_id}` applies the same parsing rule to supplied ingredient
rows. Omitted ingredients leave the saved list unchanged; explicit null or []
clears it. A supplied list replaces all ingredient rows rather than merging
individual rows. Each row requires position and original_text; omitted row
metadata receives defaults or parser results, not values from an old saved row.
Explicit parsing metadata is preserved, including null values.

Reviewed import saving does not invoke preparation, and existing recipes are not
backfilled. The mobile saved-recipe editor omits parsing fields for new/changed
rows to request parsing and preserves metadata for unchanged rows. Import review
keeps its explicit defaults for changed/new ingredients.

`GET /recipes` supports user-scoped search, filters, and sorting:

```text
q=chicken
ingredient=garlic
tag=Dinner
favorite=true
max_total_time=30
sort=recent
```

Title and ingredient searches use case-insensitive partial matching. Tag filtering uses a case-insensitive exact match. `favorite` accepts `true` or `false`, and `max_total_time` must be a nonnegative integer.

When multiple search and filter parameters are supplied, recipes must match every condition. Results remain scoped to the authenticated user.

Supported sort values:

```text
recent  newest recipes first; default
title   case-insensitive title order from A to Z
time    shortest total time first; unknown times last
```

### Recipe scaling preview

`GET /recipes/{recipe_id}/scale-preview?multiplier=2` is implemented and requires
bearer authentication. The multiplier defaults to 1 and accepts integers 1, 2, or 3.
The endpoint reads the current user's saved recipe and returns display text without
changing recipe or ingredient data.

Example response:

```json
{
  "recipe_id": "00000000-0000-0000-0000-000000000001",
  "multiplier": 2,
  "ingredients": [
    {
      "position": 1,
      "original_text": "1/3 cup flour",
      "scaled_text": "2/3 cup flour"
    }
  ]
}
```

Ingredients retain their stored positions and appear in position order. At 1x,
scaled_text is exactly original_text. At other scales, only parsed, unlocked
ingredients with valid quantity text and a nonblank name are scaled. Unsupported
or locked ingredients retain their original text. Optional and unitless ingredients
may scale. An empty recipe produces an empty ingredients list.

Missing authentication returns 401. Missing recipes and recipes owned by another
user both return 404 with `{"detail": "Recipe not found."}`. Invalid multipliers
or malformed recipe IDs return 422. Preview results are not saved. Units and names
are not pluralized or converted, and recipe servings are not changed.

## Imports

Imports create editable drafts; they do not blindly save scraped content.

```http
POST /imports/preview
POST /imports/{import_id}/save
```

`POST /imports/preview` is implemented and requires bearer authentication. It safely fetches and parses the submitted URL, returns an editable draft with `success` or `partial` status when usable data is found, and records the user-scoped import attempt. Blocked and failed attempts also create import logs and return a safe warning with no draft.

The request accepts an optional explicit copy choice:

```json
{
  "url": "https://example.com/recipe",
  "import_as_copy": false
}
```

By default, a saved recipe owned by the current user with the same normalized source URL produces a `duplicate` response before any network request. That response includes `existing_recipe_id` and the actions `open_existing` and `import_as_copy`. Retrying with `import_as_copy: true` skips the duplicate lookup and creates a new preview.

Blocked and failed responses include the actions `enter_manually` and `open_source_url`. These action values describe options for the client; they do not automatically save a recipe or open an external page.

`POST /imports/{import_id}/save` is implemented and requires bearer authentication. It accepts the user-reviewed `RecipeCreate` draft, saves `success` and `partial` imports as recipes, and returns the saved recipe with `201 Created`. The route always takes the source URL and domain from the user-owned import log rather than trusting those client-supplied fields. Recipe creation and import-log linkage share one transaction.

Missing or unowned imports return `404`. Failed, blocked, and duplicate imports return `409`, as do attempts to save an import log that is already linked to a recipe. If that linked recipe is later deleted, `ON DELETE SET NULL` makes the historical import eligible to be saved again.

`GET /imports/{import_id}` is deferred and is not registered in the API. Any future implementation must require authentication and enforce import ownership.

Allowed import statuses:

```text
success
partial
failed
blocked
duplicate
```

Failed or blocked imports return enough information for the client to show manual-entry and open-source-url fallback actions.

## Notes

```http
GET    /recipes/{recipe_id}/notes
POST   /recipes/{recipe_id}/notes
PATCH  /recipes/{recipe_id}/notes/{note_id}
DELETE /recipes/{recipe_id}/notes/{note_id}
```

## Tags

```http
GET    /tags
POST   /tags
PATCH  /tags/{tag_id}
DELETE /tags/{tag_id}
```

## Ownership rule

Every endpoint that uses `recipe_id`, `note_id`, `tag_id`, or `import_id` must verify that the object belongs to the current user.
