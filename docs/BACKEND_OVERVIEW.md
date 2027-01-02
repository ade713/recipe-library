# Backend overview

Recipe Library's backend is a FastAPI application that stores user-owned recipes
and turns external recipe pages into editable drafts. PostgreSQL holds application
data, SQLAlchemy handles persistence, Pydantic defines API contracts, and Alembic
versions the database structure. The application is organized by responsibility
within one backend, rather than split into independently deployed services.

This document explains how the implementation fits together. For setup commands,
see [backend README](../backend/README.md); for individual endpoints and fields,
see [API reference](API.md) and [data model](DATA_MODEL.md).

## Application startup

The server loads `app` from [app/main.py](../backend/app/main.py).
`create_app()` reads cached settings from [core/config.py](../backend/app/core/config.py),
creates the FastAPI application, configures CORS, and registers the central API
router under `/api/v1`. Settings read environment variables and the backend `.env`
file; configuration includes the database URL, token settings, and allowed origins.

[api/router.py](../backend/app/api/router.py) connects feature routers for auth,
recipes, recipe notes, tags, imports, ingredient scaling, and health. Feature files
specify their own paths, so an import route declared as `/preview` becomes
`/api/v1/imports/preview` after both router prefixes are applied.

[core/database.py](../backend/app/core/database.py) constructs the SQLAlchemy engine
and session factory. Constructing the engine does not create the database schema:
Alembic migrations are a separate setup/deployment operation. Each request that
needs database access gets a session through `get_db`; its `finally` block closes
the session when dependency cleanup runs.

## Architecture and responsibility boundaries

```mermaid
flowchart TD
    Client[Mobile or other API client] --> Route[FastAPI route and dependencies]
    Route --> Service[Service: multi-step workflow]
    Route --> Repo[Repository: database access]
    Service --> Repo
    Service --> External[Safe fetcher and recipe parser]
    Repo --> Models[SQLAlchemy models]
    Models --> DB[(PostgreSQL)]
    Schema[Pydantic request and response schemas] --- Route
```

**Routes** translate HTTP requests into application operations. They receive
validated inputs and dependencies, choose status codes, translate expected errors,
and commit or roll back writes. They do not implement page parsing or construct
complex recipe queries.

**Services** coordinate business workflows. For example, saving an import requires
checking its status, creating a recipe, and linking the import log. Those steps
belong together in a service. Simple recipe CRUD routes call repositories directly;
there is no extra service wrapper where it would only forward arguments.

**Repositories** construct queries and database objects. They receive a session
and explicit ownership information rather than reading HTTP headers themselves.
They may flush pending writes, but leave transaction completion to the caller.

**Schemas** and **models** serve different purposes. Pydantic schemas validate
incoming data and specify response fields. SQLAlchemy models represent tables,
relationships, and persisted values. A field can exist in the database without
being exposed through the API; `difficulty` is currently one such reserved field.

The main implementation directories are [routes](../backend/app/api/routes/),
[services](../backend/app/services/), [repositories](../backend/app/repositories/),
[schemas](../backend/app/schemas/), and [models](../backend/app/models/).

## How an authenticated request reaches application code

Consider `GET /api/v1/recipes/{recipe_id}`:

1. FastAPI matches the route and validates the path value as a UUID. For endpoints
   with request bodies, Pydantic also validates the body against the declared schema.
   Type hints alone are not the runtime validation mechanism.
2. Dependency resolution supplies the database session and current user before
   the handler runs. [get_current_user](../backend/app/api/dependencies.py) reads
   the bearer token, verifies/decodes it, converts its subject to a user ID, and
   loads that user. Invalid credentials or a missing user produce 401.
3. The route passes both `current_user.id` and `recipe_id` to the repository.
4. The repository queries for a recipe matching **both** IDs. Authentication tells
   us who is making the request; this ownership filter determines what they may
   access. A missing recipe and another user's recipe both become a 404 response.
5. The route returns the SQLAlchemy recipe. Its `RecipeRead` response model
   converts the exposed fields and relationships to the API representation.

FastAPI handles dependency resolution and validation; these are prerequisites to
calling the handler, not a manually coded sequence inside it. The same `get_db`
dependency is reused within a request through FastAPI's dependency caching.

Login follows a different entry path: [auth routes](../backend/app/api/routes/auth.py)
call the authentication service to verify credentials, then issue a signed access
token. Subsequent protected requests use that token. Logout currently acknowledges
the request and relies on the client to discard its token; it does not revoke an
already-issued token on the server.

## Recipe creation, reading, and editing

### Creating a manual recipe

```mermaid
sequenceDiagram
    participant Client
    participant Route as Recipe route
    participant Prep as Manual recipe preparation
    participant Repo as Recipe repository
    participant DB as Database
    Client->>Route: POST /recipes with RecipeCreate
    Route->>Prep: prepare_manual_recipe(payload)
    Prep-->>Route: Prepared payload
    Route->>Repo: create_recipe(session, user_id, prepared_payload)
    Repo->>DB: Add recipe, children, and tag relationships, then flush
    Repo-->>Route: Recipe object
    Route->>DB: Commit and refresh
    Route-->>Client: 201 RecipeRead
```

Before persistence, [manual_recipe_preparation.py](../backend/app/services/manual_recipe_preparation.py)
prepares text-only ingredients through the shared
[normalize_ingredient](../backend/app/services/ingredient_normalizer.py) helper.
That helper maps conservative parser results into IngredientDraft objects and is
also used by import normalization. Unsupported text remains unparsed; original
text, supplied positions, list order, and optional/scale-lock flags are preserved.

An ingredient is text-only when none of quantity, quantity_text, unit, name,
preparation_note, or parse_status was explicitly supplied. Pydantic's
model_fields_set distinguishes omitted defaults from explicit null or unparsed
values. Any supplied parsing field preserves the entire ingredient as submitted.
Preparation returns a recipe copy with only its ingredient list replaced; it
neither mutates the submitted data nor performs database work. model_copy updates
are not revalidated, so the helper supplies IngredientDraft objects directly.

Manual creation and recipe updates invoke their respective preparation helpers
before calling the repository. Reviewed import saving continues to persist
submitted metadata through the shared repository without reparsing it.

In [recipe_repository.create_recipe](../backend/app/repositories/recipe_repository.py),
scalar fields such as title and description populate the recipe itself. Ingredients,
steps, and tips become related records rather than a single opaque JSON blob.
Tags are resolved by name within the current user's tags; missing names create new
tag objects. The repository flushes the assembled records and returns the recipe.

The [recipe route](../backend/app/api/routes/recipes.py) commits and refreshes it.
Pydantic's response schema exposes the saved representation, including the assigned
ID. The caller can use that response without guessing what the database stored.

### Reading and searching

Detail queries load ingredients, steps, tips, and tags with `selectinload` so the
response can access those relationships. List queries always start with the owner
filter, then add requested title, ingredient, tag, favorite, or time conditions and
sorting. Search is currently implemented with SQL queries, not a separate search
index. List and detail responses use different schemas because library cards do
not need the entire recipe.

### Updating an existing recipe

`PATCH /recipes/{recipe_id}` validates a `RecipeUpdate` payload and performs the
same owner-scoped lookup. The repository uses `exclude_unset=True` for scalar
fields and `model_fields_set` for collections. This preserves the distinction
between omitting a field and intentionally changing it.

Before the repository call, prepare_recipe_update reuses prepare_manual_ingredient
for supplied ingredient lists. A None value returns the original payload, keeping
model_fields_set intact so omission and explicit null retain their different
meanings. Lists, including [], are placed into a model copy without changing other
fields or mutating the input. Text-only rows use the shared parser; any explicitly
supplied parsing metadata is preserved under the same contract as creation.
Ingredient positions/order and optional/scale-lock flags are retained.

Explicit ingredients null or [] clears the relationship; omission leaves it
unchanged. Integration coverage checks parsed metadata after reload, exact scaling
from persisted data, and unchanged saved ingredients after a preview. Preparation
does not change ownership lookup or commit/rollback handling.

For example, omitting `description` preserves its stored value; supplying null
clears it where allowed by the schema. Omitting `steps` leaves the saved steps
alone; supplying `steps: []` removes them. When a collection is supplied, its
contents replace the existing relationship rather than patching individual child
IDs. See [recipe schemas](../backend/app/schemas/recipe.py) for field-specific
validation and null rules.

## Importing is a preview workflow followed by a separate save

Fetching an external page is unreliable and its contents need user review. The
backend therefore separates obtaining a draft from creating a saved recipe.

```mermaid
flowchart TD
    Request[Preview request: URL and optional copy choice] --> Duplicate{Existing recipe for user and URL?}
    Duplicate -->|Yes, unless copy requested| Existing[Log duplicate; return existing ID and actions]
    Duplicate -->|No, or copy requested| Fetch[Validate target and safely fetch HTML]
    Fetch --> Parse[Parse recipe data]
    Parse --> Normalize[Normalize into RecipeDraft]
    Normalize --> Preview[Log success or partial; return draft and warnings]
    Fetch -->|Expected failure| Failure[Log blocked or failed; return fallback actions]
    Parse -->|Expected failure| Failure
    Preview --> Review[User reviews and edits draft]
    Review --> Save[Separate import-save request]
    Save --> Recipe[Create recipe and link import log]
```

### Duplicate detection and orchestration

The [preview route](../backend/app/api/routes/imports.py) receives a
`RecipeImportPreviewRequest` and calls
[preview_recipe_import](../backend/app/services/import_preview.py). Before network
access, that service checks for a saved recipe with the submitted source URL and
current owner. A duplicate produces an import log, an existing recipe ID, and
`open_existing`/`import_as_copy` actions, with no draft.

An explicit `import_as_copy: true` bypasses that lookup and requests a fresh page
preview. It does not clone the stored recipe or save anything automatically.

### Safe fetching, parsing, and normalization

[RecipeImporter](../backend/app/services/recipe_importer.py) coordinates three
separate jobs:

1. **Fetch:** [safe_fetcher.py](../backend/app/services/safe_fetcher.py) validates
   HTTP/HTTPS targets, resolves host addresses, rejects non-global addresses,
   checks redirects, limits HTML response size, and applies content-type rules.
   [safe_transport.py](../backend/app/services/safe_transport.py) connects using
   validated addresses with connection/read timeouts. Pinning validated addresses
   prevents a later DNS lookup from silently changing the destination.
2. **Parse:** [recipe_parser.py](../backend/app/services/recipe_parser.py) extracts
   recipe information from the already-fetched HTML using `recipe-scrapers`.
   Keeping fetching outside the parser makes network policy enforceable in one path.
3. **Normalize:** [recipe_normalizer.py](../backend/app/services/recipe_normalizer.py)
   converts parser output into `RecipeDraft`, assigns ingredient/step positions,
   interprets supported yield text, and collects warnings. Each ingredient passes
   through the conservative ingredient parser. A mapping helper copies its original
   text, rounded quantity, quantity notation, unit, name, preparation note, and parse
   status into IngredientDraft. The normalizer assigns positions from source order;
   is_optional and scale_locked retain their false defaults.

A normalized draft missing ingredients or steps is classified as `partial`;
otherwise it is `success`. Other missing optional information can produce warnings
without necessarily changing that status. An unparsed ingredient still supplies
usable text, so it neither makes the import partial nor adds a parsing warning.

### Expected failures are preview results

Unsafe targets become blocked-import errors; fetch or parse failures become
failed-import errors. The preview service catches these expected importer errors,
records a log, and returns a structured `blocked` or `failed` response with no
draft and with manual-entry/source-link actions. These are preview outcomes, not
successful recipe saves and not necessarily HTTP request failures.

Unexpected exceptions still propagate, and the route rolls back its transaction.
This distinction lets clients show useful fallback choices for unsupported sites
while treating authentication, validation, or infrastructure errors separately.

### Saving the reviewed draft

`POST /imports/{import_id}/save` accepts the same backend `RecipeCreate` schema as
manual creation, but calls
[save_reviewed_import](../backend/app/services/import_save.py). That service:

1. Loads the import log scoped to the current user.
2. Requires a saveable status (`success` or `partial`) and no existing recipe link.
3. Builds a trusted payload by replacing submitted source URL/domain with values
   from the import log.
4. Reuses recipe creation with the imported origin, then links the recipe to the log.

The route commits both writes together and returns the saved recipe. A nonexistent
or other-user import returns 404; an unsaveable or already-linked import returns
409. The client can edit recipe contents, but cannot use that edit to substitute
untrusted source URL/domain values for the saved import.

The log persists import outcome and provenance; it is not a complete version
history or a permanent original-draft snapshot. The draft returned to the client
is reviewed there and submitted back for saving. Full webpage HTML is not stored
by default. More details are in [import pipeline](IMPORT_PIPELINE.md).

## Data lifetime and persistence

| Data | Where it lives | Lifetime |
| --- | --- | --- |
| Users, password hashes, recipes, ingredients, steps, tips, notes, and tags | PostgreSQL records and relationships | Persist after a successful commit, across requests and application restarts. |
| Import outcome, source attribution, warnings, and recipe link | Import log in PostgreSQL | Persist after the preview/save transaction commits. A log is not a saved recipe or a full draft snapshot. |
| Fetched HTML and intermediate parser/normalizer objects | Memory during preview processing | Used to produce the response, not persisted as complete pages by the current workflow. |
| SQLAlchemy session and tracked objects | Request-scoped backend memory | Closed after the request. Uncommitted work is not durable application data. |
| Reviewed draft sent to the client | Response JSON, then client state | Does not become a recipe until a separate save request succeeds. |

The current preview workflow does not provide server-side recovery of unsaved
draft edits. An import ID identifies the log and save workflow, not a stored editor
session. Likewise, changing a saved ingredient's text does not create a permanent
history of prior wording. Source attribution allows revisiting the original site,
but cannot guarantee the page remains available or unchanged.

## Transactions and error boundaries

A SQLAlchemy session tracks objects and pending writes. **Flush** sends those
writes to the database within the current transaction; **commit** completes the
transaction. A flushed recipe is not yet a successfully committed recipe.

Write routes own commit/rollback. Repositories and import services avoid committing
so multiple operations can form one atomic unit. If linking an import fails after
creating its recipe, rollback prevents a partly completed save. Closing the session
in `get_db` is resource cleanup, not a substitute for explicitly completing the
transaction.

| Failure | Boundary that handles it | Client result |
| --- | --- | --- |
| Invalid request shape/value | FastAPI/Pydantic | 422 validation response |
| Invalid bearer credentials | Authentication dependency | 401 |
| Missing or other-user recipe/import | Route after scoped lookup/service error | 404 |
| Unsaveable/already-saved import | Import service exception mapped by route | 409 |
| Expected fetch/parse failure | Importer and preview service | Logged blocked/failed preview with fallback actions |
| Unexpected write failure | Route rollback and re-raise | Request fails; writes are not committed |

## Testing the architecture

Tests follow the same boundaries. Pure service tests check parsing, normalization,
and scaling without HTTP. Repository tests exercise queries and relationships.
Endpoint tests exercise validation, authentication, ownership, status codes, and
transaction behavior through FastAPI's test client.

[tests/conftest.py](../backend/tests/conftest.py) creates isolated in-memory SQLite
databases and overrides `get_db` on a fresh app. It also provides test users and
signed authorization headers. This keeps tests independent of a developer's
PostgreSQL data. SQLite tests do not prove every PostgreSQL-specific behavior;
production schema changes still go through Alembic and PostgreSQL verification.

The importer accepts injected fetcher, parser, and normalizer dependencies. Tests
can supply deterministic HTML/results or raise failures without contacting live
recipe websites. Safe-fetch tests exercise network policy with controlled
resolvers/requesters; endpoint tests can replace the importer dependency.

Useful examples are [recipe repository tests](../backend/tests/test_recipe_repository.py),
[importer tests](../backend/tests/test_recipe_importer.py),
[import-save service tests](../backend/tests/test_import_save_service.py), and
[import-save endpoint tests](../backend/tests/test_import_save_endpoint.py).
Check commands and local API documentation are in the [backend README](../backend/README.md).

## Where a change belongs

A new field may require a schema change, a model/migration if persisted, repository
handling, and response coverage. A new filter belongs in query construction plus
route/query validation. A rule coordinating several writes belongs in a service,
with the route retaining the transaction boundary. Website extraction issues
belong in parsing/normalization; network restrictions belong in safe fetching and
transport rather than individual routes.

## Ingredient parsing foundation

[ingredient_parser.py](../backend/app/services/ingredient_parser.py) provides a pure
`parse_ingredient_line` service returning an immutable `ParsedIngredient` dataclass.
It has no database or HTTP dependencies and does not modify the supplied text.

The supported grammar is a positive quantity followed by either a recognized unit
and nonempty ingredient name, or an explicitly supported unitless name. Quantities
may be whole numbers, decimals (including `.5`), ASCII
fractions, or mixed numbers such as `1 1/2`. Mixed numbers require a positive whole
part and a proper fractional part. Supported unit aliases normalize as follows:

| Unit family | Canonical unit | Accepted spellings |
| --- | --- | --- |
| Cup | `cup` | cup, cups |
| Tablespoon | `tbsp` | tbsp, tablespoon, tablespoons |
| Teaspoon | `tsp` | tsp, teaspoon, teaspoons |
| Gram | `g` | g, gram, grams |
| Kilogram | `kg` | kg, kilogram, kilograms |
| Ounce (mass) | `oz` | oz, ounce, ounces |
| Pound | `lb` | lb, lbs, pound, pounds |
| Milliliter | `ml` | ml, milliliter(s), millilitre(s) |
| Liter | `l` | l, liter(s), litre(s) |

Unit matching is case-insensitive. Normalization changes the unit label, not the
quantity: `0.5 kilograms` remains `0.5 kg`. There is no mass/volume conversion.
Multiword units such as `fl oz` and `fluid ounces` remain unsupported, as do attached
quantities such as `250g`. Fluid ounces must not be treated as mass ounces.

Unitless names are restricted to egg/eggs, onion/onions, and lemon/lemons. Matching
uses the entire name before the first comma, case-insensitively; original name
casing is retained. For example, `1 1/2 onions, diced` yields quantity `1.5`, unit
None, name `onions`, and preparation note `diced`. Unknown units are not silently
reinterpreted as names: `2 scoops flour`, `2 eggs flour`, and `2 large eggs` remain
unparsed. Extending the supported names requires explicit entries and tests.

Multiword names retain their case. Successful results
use `parsed`; unsupported formats return `unparsed` with empty structured fields.
After quantity extraction and unit/name classification, the parser splits at the
first comma into ingredient name and preparation note, trimming each separately.
For example, `2 cups carrots, finely chopped` yields name `carrots` and preparation
note `finely chopped`. Later commas stay in the note. An absent or blank note
becomes None; an empty name makes the whole result unparsed. This is a delimiter
convention, not semantic interpretation: names containing commas are also split,
and preparation without a comma remains part of the name. Original text is unchanged.

`original_text` preserves the complete input. `quantity_text` retains numeric
notation, including unreduced fractions; mixed-number tokens are joined with a
single space. Numeric quantities use Decimal directly, without intermediate floats.
Repeating fractions initially use the active Decimal context's precision.
After extraction, the parser passes the numeric value to
[prepare_quantity_for_storage](../backend/app/services/ingredient_quantity.py).
This pure helper rounds to three decimal places with explicit ROUND_HALF_UP to
match Numeric(10, 3). It rejects nonfinite/nonpositive input, guards oversized
values before rounding, and rejects rounded zero or values above 9,999,999.999.
The parser then returns the whole ingredient unparsed if the helper returns None.
For example, 0.0004 is unsupported, while 0.0005 becomes 0.001; 9,999,999.9995
rounds beyond the maximum and is rejected.

Successful parsing stores the rounded value in its result without changing
quantity_text or original_text: `1/3` remains the quantity text while the numeric
result is 0.333. Exact scaling uses validated quantity text rather
than multiplying that rounded approximation. Fraction-based scaling and display
formatting are not implemented by this helper. This prepares parser results for
storage; it does not add validation to existing create/edit request paths.

The internal leading-quantity helper returns a tuple of numeric quantity, quantity
text, and the remaining ingredient text, or None for invalid input. It handles
whole, decimal, fraction, and mixed-number formats once for both measured and
unitless ingredients. It requires text after the quantity, but leaves unit/name
validation to the public parser. It reuses the fraction helper and enforces the
stricter proper-fraction rule for mixed numbers. Both ingredient paths share
preparation-note handling and final result construction.

Import normalization now calls this service once per ingredient and retains all
rows, including unsupported or out-of-range quantities as unparsed original text.
The preview response exposes the structured fields; reviewed import saving uses
the existing recipe schemas and repository to persist the submitted fields.
Preview, save, and fresh recipe-detail response coverage verifies metadata survives
this flow. No additional parsing runs during save, and editing ingredient text is
a separate concern from preserving unchanged preview metadata.

Manual creation and recipe updates reuse the same parser through ingredient
normalization for text-only inputs. The existing leading-quantity scaler operates
independently. Additional countable names and units and broader preparation parsing
remain separate work.

### Exact quantity text and structured scaling

[ingredient_quantity_text.py](../backend/app/services/ingredient_quantity_text.py)
provides `parse_quantity_text(text) -> Fraction | None`. It reads quantity notation
independently of the rounded database value: `1/3` becomes exactly Fraction(1, 3),
so multiplying by three produces one instead of 0.999.

The helper accepts positive whole numbers, decimals (including `.125`), fractions,
and mixed numbers. Surrounding whitespace and whitespace between mixed-number
parts are accepted. A mixed number requires a positive whole part and a fractional
part strictly between zero and one; standalone improper fractions remain valid.
ASCII-digit format checks reject unsupported notation before conversion. Invalid
formats, zero denominators, and nonpositive values return None.

Strings convert directly to Fraction without an intermediate float or storage
rounding. The mixed-number branch reuses the single-token path for its fractional
part. This helper does not enforce database precision, parse ingredient names,
check parse status or scale locks, or mutate saved data. The structured scaling
service below applies eligibility rules before using it; a valid quantity alone
is insufficient. The recipe preview endpoint uses these helpers and supplies
the mobile recipe-detail scaling controls.

[ingredient_scaling.py](../backend/app/services/ingredient_scaling.py) takes an
IngredientDraft and returns display text without changing the input or database.
Its get_scalable_quantity helper requires parsed status, an unlocked ingredient,
and valid quantity_text. It never falls back to the rounded quantity field.
Optional ingredients may scale, and unitless counts do not require a unit.

scale_ingredient supports the typed 1x/2x/3x multiplier contract. At 1x it returns
original_text exactly. At other supported scales it requires an eligible quantity
and a nonblank name, otherwise returning the original text. Eligible quantities
are multiplied as Fraction values and passed to the existing format_quantity
helper for whole, proper-fraction, or mixed-number display. Trimmed unit and name
fields form the line; a nonblank preparation note is appended after a comma.
Stored unit/name wording is retained without pluralization or unit conversion.

This service operates on structured metadata, separately from the existing
leading-text scaling endpoint. It relies on callers to supply supported
multipliers; the Literal annotation is not runtime validation.

### Recipe scaling preview request flow

`GET /api/v1/recipes/{recipe_id}/scale-preview` in the recipes router requires the
current user and accepts an integer multiplier from 1 to 3, defaulting to 1. FastAPI
query validation enforces the range before the route casts the validated value to
the helper's Literal type. The cast only informs the type checker.

The route uses the existing owner-scoped get_recipe repository query. Missing and
unowned recipes receive the same 404. The repository loads related data, and the
ingredient relationship orders rows by stored position. RecipeRead.model_validate
converts the loaded ORM object to schema data before calling
[build_recipe_scale_preview](../backend/app/services/recipe_scaling.py).

The helper retains ingredient order and positions and delegates each line to
scale_ingredient. Its response contains recipe_id, multiplier, and an ingredients
list of position/original_text/scaled_text objects, including an empty list when
there are no ingredients. No session commit or refresh is needed: previews are
computed for the response and do not change stored quantities, text, or servings.
Endpoint tests cover ownership, authentication, multiplier validation, ordering,
exact arithmetic, and unchanged data after a fresh detail request.

The older `/ingredients/scale-preview` endpoint remains a separate leading-text
utility. Mobile recipe-detail controls request this recipe endpoint for 2x/3x
display previews and restore saved original text locally at 1x. The mobile section
keeps previews in component state; these requests do not persist a chosen scale.

## Known limitations and planned boundaries

- Ingredient parsing during import and text-only creation/updates supports only
  the grammar described above. The mobile saved-recipe editor omits parsing
  metadata for new/changed rows and preserves it for unchanged rows. Import review
  continues to submit explicit defaults for changed/new rows. Older unchanged
  unparsed ingredients are not backfilled; the leading-quantity scaler operates
  independently.
- Authentication issues expiring access tokens without a refresh-token workflow.
  Logout does not revoke an issued token, so client deletion is not server revocation.
- Import previews depend on external page accessibility and supported recipe data.
  A blocked/failed result is an expected product outcome, not a reason to bypass
  website restrictions.
- Import rate limits and other public-deployment safeguards remain tracked work.
  Safe-fetch protections do not imply every deployment control is implemented.
- Unsaved draft recovery, original-draft snapshots, and recipe version history are
  not provided by the current import log.

See [security](SECURITY.md), [app considerations](APP_CONSIDERATIONS.md), and
[roadmap](ROADMAP.md) for requirements and follow-up scope rather than treating
this list as a separate implementation backlog.
