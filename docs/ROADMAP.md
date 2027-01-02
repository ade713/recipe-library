# Roadmap

## Phase 0: Scaffold

- Repo structure
- Backend FastAPI app
- Health route
- Handoff docs

## Phase 1: Pure Python learning utilities

- Ingredient scaling
- Basic leading-quantity parsing within the scaling utility
- URL validation
- Domain extraction

## Phase 2: Safe URL planning

- Tests for unsafe URLs
- Safe-fetch skeleton
- SSRF prevention TODOs
- Timeout, redirect, response-size TODOs

## Phase 3: API basics

- Pydantic schemas
- Temporary utility endpoints
- FastAPI request/response practice

## Phase 4: Database

Status: Complete

- [x] SQLAlchemy models
- [x] Alembic migrations
- [x] Core recipe tables

## Phase 5: Manual recipe CRUD

Status: Complete

- [x] Create recipe manually
- [x] List recipes
- [x] View recipe detail
- [x] Update recipe
- [x] Delete recipe
- [x] Manual entry as fallback path for failed imports

## Phase 6: Notes and tags basics

Status: Complete

- [x] Notes CRUD
- [x] Tags CRUD

## Phase 7: Auth and ownership

Status: Complete

- [x] Register/login
- [x] Current user dependency
- [x] Protected recipe, note, and tag routes
- [x] Ownership checks for recipes, notes, and tags

## Phase 8: Search and filters

Status: Complete

- [x] Title and ingredient search
- [x] Tag filter
- [x] Favorite filter
- [x] Maximum total-time filter
- [x] Sort options

## Phase 9: Safe recipe import

Status: Complete

- [x] Require authentication and user ownership for implemented preview/save endpoints
- [x] Preview endpoint
- [x] Duplicate URL check
- [x] Safe URL fetcher
  - [x] Validate URL structure and resolved public destinations
  - [x] Define validated limits and operational failure types
  - [x] Enforce connection and read timeouts
  - [x] Limit redirects and revalidate every destination
  - [x] Limit response size and require HTML content
- [x] Parse recipe
- [x] Normalize draft
- [x] Save import logs
- [x] Failed/blocked/manual-entry fallback behavior

## Phase 10: Save imported recipes

Status: Complete

- [x] Save edited import draft and related records transactionally
- [x] Preserve trusted source URL/domain
- [x] Link import log to saved recipe
- [x] Reject unsaveable and already-saved import states
- [x] Test the complete preview-edit-save workflow

## Phase 11: Mobile MVP

Before beginning this phase, complete cleanup PRs 1–5, 6A, and 6B in the [Backend Cleanup Plan](BACKEND_CLEANUP_PLAN.md). Import-save and import-preview orchestration are separate PRs for manageable review. The remaining validation, database-parity, dependency-upgrade, and deployment-hardening items are scheduled separately so they do not delay mobile MVP work.

- [x] Expo setup: SDK 57, root stack, and initial screen verified on Android
- Library screen
- Manual create/edit screen
- Import screen
- Preview/edit screen
- Recipe detail screen
- Notes UI

## Deferred ingredient parsing: before private MVP release

A pure ingredient parser foundation now supports whole, decimal, fraction, and mixed quantities with recognized cup/tablespoon/teaspoon units plus grams, kilograms, ounces, pounds, milliliters, and liters. Unit normalization does not convert quantities. The first comma after the unit separates a preparation note from the ingredient name; blank notes become None and blank names remain unparsed. It preserves original text and returns unparsed results for unsupported formats. Import normalization now populates structured fields for supported ingredients; unsupported lines retain original text with `unparsed` status.

- Extend unit and countable-name coverage conservatively; unitless egg/eggs, onion/onions, and lemon/lemons now support all existing quantity formats.
- Consider broader preparation formats beyond the first-comma convention.
- [x] Integrate structured parsing with import normalization and verify preview/save/reload preservation.
- Parser results use three-decimal ROUND_HALF_UP storage precision with zero/overflow fallback. Structured scaling now uses exact Fraction values from quantity text for parsed, unlocked ingredients and formats whole/fraction/mixed-number results. Original text is preserved at 1x and for unsupported ingredients. The authenticated recipe preview endpoint now exposes ordered scaling results without saving changes. Mobile recipe-detail controls now display these previews; unit conversion and pluralization are not implemented.
- Preserve original ingredient text and mark parsing confidence.
- [x] Connect mobile scaling API/service helpers to 1x/2x/3x recipe-detail controls with pending/error feedback and stale-request handling.
- [x] Verify the import-to-scaling flow on Android, leaving unclear ingredients unchanged and resetting detail to 1x on reopening.
- [x] Reuse ingredient normalization for text-only manual creation, preserving explicit metadata and flags; verify create/reload/scaling through the API and Android.
- [x] Add backend PATCH preparation for text-only ingredient rows, preserving explicit metadata, omitted fields, and null/empty clearing semantics.
- [x] Adapt mobile editing payloads to omit parsing metadata for new/changed rows while preserving unchanged rows and import-review behavior; verify save/reload/scaling and failure/retry on Android.
- Older unparsed recipes are not backfilled.

## Phase 12: Portfolio polish

- Screenshots
- README demo flow
- Tests
- Deployment notes
- Seed data
