# Mobile App

React Native / Expo app using TypeScript and Expo Router. Authentication,
recipe library search/filtering, manual creation/editing, detail views, and import
previews with draft editing and saving are connected.

See the [mobile overview](../docs/MOBILE_OVERVIEW.md) for architecture, navigation,
state ownership, and end-to-end user flows.

## Local setup

Use Node.js LTS (initial setup verified with Node 24.11.0 and npm 11.6.2).
From the repository root:

```bash
cd mobile
npm ci
npm start
```

Install Expo Go on the Android phone, connect it to the same Wi-Fi as the
computer, and scan this server's QR code. Start the server from this folder,
not the temporary generated starter. Stop it with Ctrl+C.

Type-check from `mobile/`:

```bash
npx tsc --noEmit
```

No output with a successful exit means the check passed. Expo generates
`expo-env.d.ts` and `.expo/`; these are ignored. Commit `package-lock.json`
for reproducible installs. Web support is not configured yet despite the
placeholder `web` script.

## Configuration

- `app.json`: app identity, portrait orientation, and Expo Router configuration.
- `app/_layout.tsx`: shared stack navigation and screen headers.
- `app/index.tsx`: the initial Recipe Library screen.
- `tsconfig.json`: Expo defaults, strict checking, and the `@/*` source alias.

## Connect a physical Android phone to FastAPI

From the repository root, with backend dependencies and settings configured:

```bash
cd backend
.venv/bin/uvicorn app.main:app --reload --host 0.0.0.0
```

Use a trusted local network: this exposes the development server to other
devices. Keep the Mac and phone on the same Wi-Fi. Find the Mac's Wi-Fi IP in
System Settings → Wi-Fi → Details → TCP/IP, then open
`http://YOUR_MAC_IP:8000/api/v1/health` in the phone browser. Expect
`{"status":"ok"}`. This checks API availability, not database connectivity.

The Mac's LAN IP can change after switching networks. Update the local setting
and reload Expo when it changes. Binding Uvicorn to 127.0.0.1 only permits local
Mac access; use 0.0.0.0 for phone access, but use the LAN IP in the mobile URL.

Create `mobile/.env.local` with the same IP:

```dotenv
EXPO_PUBLIC_API_BASE_URL=http://YOUR_MAC_IP:8000/api/v1
```

Replace the placeholder, restart Expo from `mobile/`, and tap Check API. Expect
`ok`. Keep FastAPI running. On a phone, `localhost` means the phone itself;
`0.0.0.0` is a server listening address, not the address to enter in the app.
If the Mac's IP changes, update this file and restart Expo.

`.env.local` is ignored by Git. `EXPO_PUBLIC_` values are bundled into the app,
so never put secrets or access tokens in them. Local HTTP is for development;
deployed API connections should use HTTPS.

## Client behavior and tests

`src/api/client.ts` prepends the configured API base URL, normalizes request
headers, and defaults Content-Type to application/json only when absent.
Caller-provided headers are preserved. Unsuccessful HTTP responses throw
`ApiError` (defined in `src/api/errors.ts`), an Error subclass with a readonly
numeric `status` and the message `API request failed: <status>`. Network errors
propagate unchanged rather than being converted to HTTP errors. Callers can
use `error instanceof ApiError` and `error.status` instead of parsing messages.
Successful JSON responses are parsed; 204 responses return undefined without
parsing. The return type is `Promise<T | undefined>`; the generic type is an
expectation, not runtime response validation.

From `mobile/`:

```bash
npm test -- --runInBand
npx tsc --noEmit
```

Use `npm run test:watch` during development. Jest uses the jest-expo preset;
client tests mock fetch rather than calling the backend. Eight tests cover JSON
responses, default/preserved headers, HTTP 401/500 errors, network errors, and 204
responses. Each JSON mock creates a fresh Response; spies are restored between
tests. A separate ApiError test verifies its status and standard error behavior.
Authentication UI integration and server error-body parsing remain separate
follow-up work; this change exposes HTTP status, not backend validation details.

## Authentication API helpers

`src/types/auth.ts` defines LoginRequest, RegisterRequest, TokenResponse, and UserResponse to
match backend JSON, including snake_case token fields and string user IDs.
These TypeScript types do not validate responses at runtime.

`src/api/auth.ts` provides:

- `login(payload)`: POST credentials as JSON to `/auth/login` and return the
  token response without storing it.
- `getCurrentUser(token)`: GET `/auth/me` with the supplied Bearer token and
  return the user profile without reading SecureStore.

The helpers reject unexpected undefined responses and propagate API client
failures. The session service coordinates sign-in and storage; the provider
exposes authentication state, and the backend validates tokens. Ten tests mock
apiFetch to cover successful requests, empty responses, and propagated failures.

`register(payload)` posts JSON to `/auth/register` and returns UserResponse.
The backend responds with HTTP 201 for account creation, not an access token.
The helper rejects undefined responses and propagates errors unchanged, including
ApiError(409) for a duplicate account and network failures. It does not sign in,
store a token, or update auth state. RegisterRequest is separate from LoginRequest
so the contracts can evolve independently. RegisterScreen now reuses AuthForm
and is available at /register for signed-out users.

```bash
npm test -- auth.test.ts --runInBand
```

The login form is connected through LoginScreen and AuthProvider. Registration
creates an account without signing in. Helper tests alone do not establish end-to-end authentication.

## Recipe-list API helper

`listRecipes(token)` in `src/api/recipes.ts` requests `/recipes` with the supplied
Bearer token and returns a typed `RecipeListResponse`. The backend scopes results
to the authenticated user; no user ID is sent. `RecipeSummary` matches the JSON
response, including nullable fields and string-serialized decimal servings.

Five mocked tests cover the authenticated request, an empty library, a missing
response, and unchanged authentication/network errors. `{ items: [] }` is valid;
an undefined response is rejected. Search and filter controls remain follow-up work.

```bash
npm test -- --runInBand src/api/__tests__/recipes.test.ts
```

## Recipe scaling preview API

`RecipeScaleMultiplier` and `RecipeScalePreviewResponse` describe the backend
preview contract. `getRecipeScalePreview(token, recipeId, multiplier)` sends an
authenticated GET to `/recipes/{recipeId}/scale-preview?multiplier={multiplier}`.
It returns the original response, accepts an empty ingredients list, and rejects
undefined with an expected-response error. API failures propagate unchanged.

`loadRecipeScalePreview(recipeId, multiplier)` retrieves the stored token, rejects
null credentials before requesting, and delegates to the API helper. Storage
failures also prevent a request. Neither layer scales ingredients or saves preview
data. The multiplier union is compile-time checking; backend validation remains
the runtime boundary.

RecipeIngredientsSection owns the requested multiplier, successful preview, and
loading/error feedback. RecipeScaleControls renders one controlled set of 1x/2x/3x
buttons. Initial 1x and returning to 1x use original text locally; 2x/3x request
previews without changing saved ingredients or servings. Empty lists have no controls.
Pending requests disable controls and preserve the last successful display.
Failures retain that display and offer retry. Effect cleanup ignores late results;
the detail screen unmounts the section on blur/reload so reopening starts at 1x.

Android verification covered fresh-import scaling, unchanged unsupported lines,
1x restoration, pending controls, failure/retry, navigation reset, and layout.
The temporary verification delay has been removed. Older unparsed imports are
not backfilled. New manual recipes also parse supported ingredient text on the
backend during creation. Verify scaling with a new manual recipe or a fresh import;
saved-recipe editing now requests backend parsing for new/changed rows while
retaining unchanged metadata. RecipeEditScreen opts into requestIngredientParsing;
the shared form forwards it to the formatter only at submission. New/changed rows
omit parsing metadata and preserve flags, with false flags for new rows. Failed
saves retain the draft for retry. Import review leaves the option disabled and
keeps its explicit null/unparsed defaults. RecipeIngredientInput is shared by
creation/update payloads; loaded ingredients retain the full response type.

```bash
npm test -- --runInBand src/api/__tests__/recipe-scale-preview.test.ts src/recipes/__tests__/recipe-scale-preview-service.test.ts
npx tsc --noEmit
```

## Recipe Library loading

`src/recipes/recipe-service.ts` coordinates secure token retrieval and the recipe
API helper. Four tests cover success, missing credentials, storage failure, and
API failure propagation without duplicating HTTP-level tests.

The library loads on mount and displays recipe summary cards, loading feedback, a safe
error with Retry, or an empty-library message only after a successful empty
response. Retry reruns the effect through an attempt counter. Cleanup prevents
late state updates but does not cancel requests. Sign-out remains available.
Eight screen tests cover sign-out and recipe loading, including successful and
pending retries; navigation tests mock recipe loading at the service boundary.

Android smoke testing confirmed saved titles load and session-restoration recovery
works after PostgreSQL is restarted. Recipe-loading retry is covered by automated
tests, not verified on-device. Stopping PostgreSQL and reloading the app exercised
the restoration gate before the library mounted, not the recipe Retry button.

`RecipeSummaryCard` receives a `RecipeSummary` and displays its title, optional
image/time/servings, tags, and favorite indicator. Eleven component tests cover
rendering, absent metadata, and zero minutes. A `FlatList` renders the cards with
recipe IDs as stable keys; the screen integration test checks summary metadata.
The pending sign-out test wraps its initial press in awaited `act` to avoid
overlapping React updates; no fake-timer hooks are needed in this suite.

Android checks confirmed card content and scrolling through a library larger than
one screen. A bottom-edge `SafeAreaView` from `react-native-safe-area-context`
keeps Sign out above Android system navigation; the user verified the fix.
Broader layout polish, search, and filters remain follow-up
work. The temporary Check API control is unchanged.

## Recipe detail navigation and initial content

Cards accept an optional press callback. The library pushes `/recipes/[id]` with
the selected recipe ID, and the detail route is inside the authenticated
`Stack.Protected` group. The route reads `id` and passes it to RecipeDetailScreen.
Backend authentication and ownership checks remain authoritative.

`getRecipe(token, recipeId)` returns a typed RecipeDetailResponse, rejects an
undefined response, and preserves API errors. Response types use backend
snake_case keys and decimal strings; they do not validate JSON at runtime.
`loadRecipe(recipeId)` reads the stored token, rejects missing credentials, and
preserves storage/API failures.

The screen shows loading, safe errors with Retry, or a scrollable title,
original ingredient lines, and numbered instructions. Empty ingredient and step
lists have explicit messages. An attempt counter drives retries; effect cleanup
prevents stale updates but does not cancel requests. Ten screen tests cover these
states, including repeated failed retries and pending retries.

Android checks confirmed card-to-detail navigation, different selected recipe
titles, Back navigation, failed loading with the backend stopped, and successful
Retry after restarting it. Final Android checks confirmed original ingredient text,
numbered instructions, both empty-section messages, and content replacement when
switching recipes. A bottom-edge SafeAreaView around the detail ScrollView fixes
content overlapping Android system navigation; scrolling to the final content
above the navigation controls was verified on-device.

This PR stops at initial ingredients/instructions. Source attribution UI and
further detail presentation belong in follow-up PRs. Structured ingredient parsing
now runs during backend import normalization, with unsupported lines remaining
unparsed. The recipe scaling-preview endpoint and mobile API/service helpers
are connected to 1x/2x/3x recipe-detail controls with loading and retry feedback.

The next separate task is shared typed recipe test-fixture builders to reduce
repetition across suites while preserving test behavior. Keep UI features and
loading-state refactoring outside that cleanup PR.

## Sign-in, local sign-out, and session restoration

`src/auth/session.ts` coordinates the API and storage helpers:

- `signIn(payload)` awaits login, fetches the user with the issued token, then
  awaits secure token storage before returning the user. Login failure prevents
  profile lookup and saving; profile failure prevents saving; storage failure
  rejects instead of reporting successful sign-in.
- `signOut()` awaits local token removal without a backend request, allowing
  local sign-out while offline. Removal failures propagate. The provider now
  clears auth state after this helper succeeds; it does not revoke backend tokens.
- `restoreSession()` reads the stored token and returns null when none exists.
  Otherwise, it fetches the user. A profile lookup rejected with ApiError status
  401 triggers awaited token removal before returning null. Other errors
  propagate without removing the token. Storage-read failures prevent profile
  lookup; a failed removal after 401 propagates the cleanup error rather than
  reporting successful cleanup.

Thirteen mocked tests cover sign-in and local sign-out, plus restoration with
no token, a valid profile response, HTTP 401, network failure, HTTP 500,
storage-read failure, and cleanup failure.

```bash
npm test -- session.test.ts --runInBand
```

Restoration uses ApiError type/status checks, not message parsing. Network or
server failure does not establish that credentials are invalid, so the stored
token is preserved. The provider invokes this service on mount, with visible
loading/error/retry UI. Saved-session restoration after reopening was verified on Android.
No user is restored on a failed profile request.

## React authentication state

`src/auth/auth-state.ts` defines a discriminated union for loading, signedOut,
authenticated (with a user), and error (with a message). Its pure reducer handles
restoration, signInSucceeded, and signOutSucceeded actions without calling the API or storage.

`src/auth/auth-provider.tsx` owns this state and exposes it through `useAuth()`.
The provider starts restoration on mount, dispatches the result, and exposes a
safe error message instead of raw dependency errors. Its effect cleanup guard
prevents dispatch after cleanup; it does not cancel the underlying request.
Using useAuth outside AuthProvider throws a clear error. Its return value is now
`{ state, retryRestoration, signIn, signOut }`; consumers read state with `const { state } = useAuth()`.
Raw dispatch is not exposed.

The provider's `signOut(): Promise<void>` awaits the session service's local
token removal before dispatching signOutSucceeded. The reducer returns a fresh
signedOut state without the previous user. Pending or failed removal preserves
the authenticated state; failures propagate for the caller to handle. No backend
request is made, and local removal does not revoke a copied token on the server.
The library screen now calls provider signOut from its Sign out control. It owns
pending state and safe error feedback, disables repeated presses while removal
is pending, clears prior feedback on retry, and resets pending state in finally.
This behavior stays in the screen rather than introducing a one-off button
component; extract shared components when reuse or complexity justifies it.
Two screen tests cover safe failure feedback and pending duplicate-press prevention.
A navigation test verifies successful sign-out opens login.

The provider's `signIn(payload): Promise<void>` awaits the session service before
dispatching signInSucceeded with the returned user. Authentication, profile lookup,
and token storage must all succeed first. Pending or failed sign-in leaves a
signed-out caller signed out; failures propagate to the caller. The standalone login
form owns submitting state and login-error feedback, rather than using
the restoration error state and hiding the form behind the restoration gate.

`retryRestoration()` dispatches restoreStarted to show loading and clear the
previous error, then increments an attempt counter using a functional state
update. The counter is an effect dependency, so changing it cleans up the prior
effect and starts another restoration attempt. Success updates the auth state;
failure exposes the same safe message and permits another retry. The cleanup
guard suppresses late dispatch, not network or storage side effects.

`app/_layout.tsx` nests AuthProvider → AuthRestorationGate → AppNavigator → Stack.
The gate reads context and displays AuthRestorationStatus while loading or in
error. The status component shows a progress indicator or the safe error message
and a Retry button wired to retryRestoration. Both signedOut and authenticated
states show children; this gate waits for restoration, not authentication, and
does not itself protect routes. AppNavigator uses Stack.Protected to allow index
only when authenticated and login only when signed out. Backend authentication
and ownership checks remain required. Sign-out is available on the library placeholder.

On Android, the user verified invalid-credential feedback, successful login and
profile requests (both HTTP 200), automatic library navigation, Android Back not
returning to login, and saved-session restoration after closing and reopening.
Health connectivity also passed after correcting the LAN IP/server binding.
The user also verified Sign out returns to login, Android Back cannot reopen the
library, closing/reopening remains signed out, and signing in again works.
Device restoration-error/retry recovery was subsequently verified after restarting PostgreSQL.

Six reducer tests cover state transitions; fourteen provider tests cover initial
loading, signed-out and authenticated results, safe error messaging, and the
missing-provider guard, successful retry, pending-retry loading/error clearing,
and failed retry without raw error leakage, plus successful, failed, and pending
sign-in and sign-out. Failure and pending tests use renderHook to exercise the context method
directly; success tests exercise a test consumer's buttons. Repeated test
strings are kept in file-local constants independent of production messages.
Four status-component tests cover
progress, error/retry, and both settled states. Four gate tests use the real
provider with mocked restoration to cover hidden content while loading,
failed-restoration retry recovery, and both settled states. React Native Testing
Library supports the component tests.

```bash
npm test -- auth-provider.test.tsx --runInBand
npm test -- auth-state.test.ts --runInBand
npm test -- auth-restoration-status.test.tsx auth-restoration-gate.test.tsx --runInBand
```

## Shared authentication form

`src/auth/auth-form.tsx` accepts an async `onSubmit(AuthFormValues)` callback;
it does not call the API, store tokens, or navigate. Controlled email/password
inputs have visible and accessibility labels, and the password input uses
secureTextEntry. The form rejects empty or whitespace-only email and empty
password before submission. Email trimming is only used for the blank check;
submitted values, including password whitespace, are unchanged.

While submitting, the button is disabled and the handler guards against another
submission. Errors display a safe generic message rather than raw dependency
details. Starting a valid retry clears the old message, and finally resets the
submitting state after success or failure. This does not cancel pending requests.

AuthFormValues is a form-owned email/password shape, independent of LoginRequest
and RegisterRequest. Required submitLabel and submitErrorMessage props let screens
choose workflow-specific copy. LoginScreen supplies the existing sign-in values;
the form does not branch on login versus registration. Only the test helper has
default labels/messages, supplied through an options object.

Twelve tests cover custom validation, configurable labels/messages, rendering, exact credentials, pending/duplicate-press behavior,
safe error feedback, retry error clearing, three missing-field cases, and password
whitespace preservation. LoginScreen passes useAuth().signIn to the form, and
app/login.tsx re-exports the screen as the route default. One integration test
checks this connection; router tests cover signed-out library access,
authenticated login access, and automatic navigation after sign-in. Option C
styling and broader keyboard/accessibility checks remain pending.

A focused test-overlap audit is deferred follow-up work, not a blocker for mobile
progress. Keep behavior tests at their owning layer and integration tests focused
on wiring and navigation rather than repeating every form/provider scenario.
The API client still has no explicit request timeout; stalled-request handling
is follow-up work identified during the phone connectivity check.

## Registration screen

RegisterScreen supplies AuthForm with registration copy and a synchronous
validator returning a message or null. AuthForm runs optional validation after
blank-field checks and before submission. Registration rejects passwords shorter
than eight characters; login does not apply this new-account rule. Backend
validation remains authoritative.

Successful registration replaces the form with account-created feedback and a
Sign in link using replace navigation. Success state is set only after the API
resolves; failures remain in the form with safe feedback. Registration does not
store a token or change auth state. Login links to /register, which shares the
signed-out protected group. In-memory test route maps include all declared routes.

Four screen tests cover seven/eight/longer password boundaries and failure without
false success. Six navigation tests include opening registration and returning
to login after account creation. The user confirmed the Android smoke checklist:
short-password validation, new-account creation (201), signed-out success feedback,
return to login, and successful sign-in using the newly created account.

After auth, audit repeated frontend constants alongside test overlap. Extract
genuinely shared values into focused modules, not a catch-all constants utility;
keep screen copy and test fixtures local when sharing provides no benefit.
If a new route is missing from generated types, restart Expo to regenerate them;
do not manually edit .expo/types/router.d.ts or bypass the type check.

```bash
npm test -- auth-form.test.tsx --runInBand
```

## Recipe update API foundation

`RecipeUpdateRequest` supports an optional title and nullable description. The
`updateRecipe(token, recipeId, payload)` helper sends an authenticated PATCH to
`/recipes/{id}` and returns the saved `RecipeDetailResponse`. A missing response
is rejected; API and network errors propagate unchanged.

The helper serializes only the supplied payload. Undefined properties are
omitted by JSON.stringify, and no creation defaults are added: fields omitted
from an update must remain unchanged. For example, supplying `tags: []` in a
future update would explicitly clear tags rather than leave them untouched.

Eight helper tests cover title-only serialization, omitted title, missing
response, and unauthorized/not-found/validation/server/network failures. All
354 mobile tests across twenty-two suites, TypeScript, and whitespace checks
passed for the API foundation milestone. The helper is now connected to the
editing flow below. Additional editable fields remain separate work.

## Editing recipe titles and descriptions

Recipe detail exposes an Edit recipe action leading to the protected
`/recipes/[id]/edit` route. The editor loads the requested recipe with safe
loading/error/retry states. Effect cleanup guards both late successes and
failures. The form mounts after loading, initializes local title state from the
saved title and description, and preserves both edits after failed saves.
The components are named RecipeEditForm and RecipeEditScreen; the shared
RecipeEditFormValues type keeps the form and screen submission contract aligned.

Submission trims surrounding whitespace, rejects blank titles and titles over
255 Unicode code points, and disables inputs and repeated saves while pending.
The multiline description preserves internal line breaks and trims surrounding
whitespace only on submission. Blank descriptions are sent as null to clear the
saved value; undefined is omitted and would leave it unchanged. Existing
descriptions are prefilled so editing only the title preserves their content.
`saveRecipeChanges` retrieves stored credentials and forwards only the update
payload. Save failures stay in the form; success passes the saved recipe to the
route through onSaved. Other recipe fields remain unchanged.

Opening Edit pushes a route so Back can discard edits and return to detail.
After saving, dismissTo returns to the existing detail entry, or replaces Edit
when no detail entry exists. The detail route passes its focus state to the
screen; the loading effect refreshes when focus returns. This prevents both a
duplicate detail entry and a stale title after saving. The optional focus prop
defaults to true for callers without navigation context.

All 389 mobile tests across twenty-four suites, TypeScript, and whitespace checks
pass. Coverage includes description prefilling, editing, clearing, untouched
values, failed-save preservation, and null-versus-undefined serialization, along
with the existing title and navigation coverage. Android verified multiline
editing, clearing, title-only preservation, failed-save retry, keyboard access,
and Back navigation.

Recipe library cards now use a blue border, rounded corners, inner padding, and
spacing between cards to separate their content visually. This styling is a
focused follow-up to description editing. All 17 card tests pass; Android checks
verified separation, long-title/tag readability, and navigation by tapping cards.

## Editing recipe times

The edit form prefills prep, cook, and total times in a three-column row labeled
Times (minutes). Null or absent times appear blank; zero remains visible. Each
field is independently editable, including total time, which is not calculated
from prep and cook times.

Submission trims input, accepts nonnegative safe integers, and sends null for
cleared fields. Invalid values show validation feedback before saving starts.
The update request preserves explicit zero/null and omits undefined properties.
The screen passes saved times into the form so edits to other fields do not
accidentally clear them. Failed saves preserve entered values for retry.

All 404 mobile tests across twenty-five suites, TypeScript, and whitespace checks
pass. Android verified prefilling including zero, independent total edits,
clearing, validation/correction, failed-save retry, and keyboard access. The
visible time-unit heading was added during final cleanup after that verification.
Servings editing is covered below; other editable fields remain separate milestones.

## Editing recipe servings and yield

The edit form prefills the saved decimal quantity and unit in a shared row.
Null values appear blank, and zero remains visible. Quantity accepts finite,
nonnegative numbers, including fractions. Units retain spaces during typing
and are trimmed when submitting.

Clearing either field sends null independently, preserving the other value.
Untouched saved values are included when saving other edits. Both inputs are
disabled during submission, and failed saves preserve entered values for retry.
The PATCH request type allows omitted fields; undefined properties are omitted
from JSON while zero and explicit null are preserved. Editing this base yield
metadata does not scale ingredients.

All 419 mobile tests across twenty-six suites, TypeScript, and whitespace checks
pass. Coverage includes prefilling, zero/fractions, independent clearing,
validation/correction, pending controls, failed-save retry, and serialization.
Android checks verified the servings editing flow.

## Editing recipe image URLs

The edit form prefills the saved image URL and preserves it when other fields
are saved. Submission trims surrounding whitespace, validates HTTP/HTTPS, and
sends the original trimmed string rather than URL-normalized text. Blank input
sends null to clear the image; omitted PATCH properties leave stored values
unchanged. The input is disabled while saving, and failed saves preserve edits.

All 437 mobile tests across twenty-seven suites, TypeScript, and whitespace
checks pass. Form, screen, and API coverage includes unchanged/edited/cleared
URLs, invalid protocols, correction, pending controls, retry, and serialization.
Android verified prefilling, preservation, replacement in detail/library,
clearing, invalid-input correction, recovery from a broken image URL, and
failed-save preservation. This uses existing remote-image rendering and fallback
behavior; uploads and source attribution editing remain separate work.

## Editing recipe favorite status

The edit form prefills a Favorite switch from the saved recipe. Local boolean
state tracks changes, and submission always includes is_favorite, including
false to remove favorite status. Omitting the optional PATCH field leaves the
stored value unchanged. Saving other fields preserves the existing selection.
The switch is disabled during saving and retains its selection after failure
for retry. Favorite status is separate from recipe tags.

All 450 mobile tests across twenty-eight suites, TypeScript, and whitespace
checks pass. Form, screen, and API tests cover both initial values, toggling,
pending controls, failure/retry, and true/false/undefined serialization.
Android verified prefilling, both toggle directions, persistence, detail/library
updates, untouched preservation, and pending/failure behavior.

## Manual recipe time entry

The creation form accepts optional prep, cook, and total times in minutes.
The fields share one equal-width row under Times (minutes), with short visible
labels and full accessibility labels. Inputs have a minimum height of 48 and
horizontal padding. The user verified this layout on Android with normal and
enlarged text. Each input keeps string state while editing. Before saving, blank or whitespace-only
values become undefined and are omitted from JSON; zero remains a valid value.
Nonblank values must convert to nonnegative safe integers. Total time is entered
independently rather than calculated from prep and cook time.

Invalid input shows `Enter times as whole minutes, zero or greater.` before
the form enters its submitting state. Save failures use separate feedback and
preserve the entered values for retry. The numeric keyboard assists entry but
does not replace validation.

Form tests cover conversion, blank values, invalid values, correction, and retry
preservation. Existing API and navigation tests cover serialization and forwarding.
All 256 mobile tests across twenty suites and TypeScript checks passed. Android
checks verified saved times including zero and an independent total, blank times,
failure/retry preservation, and keyboard and scrolling access.

## Manual recipe servings and yield entry

The creation form accepts an optional quantity and unit in a shared row below
times. Quantity uses a decimal keyboard and accepts finite nonnegative numbers,
including decimals and zero. Blank quantities remain unspecified. Unit text is
trimmed, and blank units become undefined; JSON serialization omits undefined
fields. Unit input disables autocorrection and automatic capitalization.

Quantity validation runs before saving and uses separate feedback from save
failures. Failed saves preserve both inputs for retry. The existing detail screen
shows servings when no unit is supplied and yield when a unit is present; without
a quantity, it hides the display. This change does not implement ingredient scaling.

The times and yield sections reuse fieldsRow, fieldColumn, and compactInput
styles. Visible text constants remain distinct from accessibility labels.
Form tests cover conversion, blanks, invalid quantities, correction, and retry;
existing API and navigation tests verify serialization and forwarding. All 264
mobile tests across twenty suites and TypeScript checks passed. The user verified
Android decimal yield with a unit, quantity without a unit, zero and blanks,
failed-save retry, decimal keyboard access, and enlarged-text layout.

## Manual recipe description entry

An optional multiline description input appears below the title. It keeps entered
text unchanged during editing, then trims surrounding whitespace on submission
while preserving internal line breaks. Blank descriptions become undefined and
are omitted from JSON. Failed saves preserve the text for retry.

The input has a minimum height of 96 and top-aligned text. Form tests cover
normalization and retry preservation; existing API and navigation tests verify
serialization and forwarding. All 267 mobile tests across twenty suites,
TypeScript, and whitespace checks passed. The user verified Android multiline
editing, keyboard/scrolling access, blank submission, and failed-save retry.
The detail screen now displays nonblank descriptions directly beneath the title,
preserving the original text, including surrounding whitespace and internal line
breaks. Null, empty, and whitespace-only descriptions render no description block.
A test ID locates the block without replacing its screen-reader text with a generic
accessibility label. All 39 detail-screen tests and TypeScript checks passed; the
user verified multiline display and absent-description behavior on Android.

## Manual recipe source URL entry

The creation form accepts an optional original-recipe URL below the description.
It trims surrounding whitespace, omits blanks, and checks that nonblank input
parses as an HTTP/HTTPS URL before saving. The client submits the trimmed input
rather than the parsed URL's serialized form, preserving its entered spelling,
query, and fragment. Backend HttpUrl validation may still normalize the URL.

The URL keyboard disables autocorrection and automatic capitalization. Invalid
input shows correction feedback before submission; failed saves preserve the URL
for retry. The existing detail-screen source link opens saved URLs. This field
does not fetch or import the webpage, and adds no other source metadata.

Form tests cover HTTP/HTTPS, blanks, invalid input, correction, preservation of
entered URL text, and retry. Existing API and navigation tests verify forwarding
and serialization. The full 281-test mobile suite and TypeScript passed before
the final test cleanup; all 53 form tests and TypeScript passed after cleanup.
Android checks verified saving/opening a valid source,
blank submission, invalid-URL correction, and failed-save retry.

## Manual recipe image URL entry

An optional image URL input appears below the original-recipe URL. Both fields
share parseOptionalHttpUrl, which trims surrounding whitespace, omits blanks,
and accepts HTTP/HTTPS URLs. Each field retains independent state and its own
validation message. The client preserves the trimmed input rather than
serializing the parsed URL; backend validation may still normalize it.

Failed saves preserve both URLs for retry. Library cards already display saved
image URLs. Detail-screen display is described below; uploads and form previews
remain separate work. URL validation does not fetch or verify image content.

Form tests cover URL spelling, blanks, invalid input, field independence,
correction, and retry. Existing API/navigation tests verify forwarding and
serialization. All 290 mobile tests across twenty suites and TypeScript passed.
The user verified Android image saving and library-card display, blank submission,
invalid-image-URL correction, and preservation of both URLs through failed-save retry.

## Recipe detail tags

The detail screen displays saved tag names as read-only chips in a wrapping row
above Ingredients. A Tags heading is exposed as an accessibility header. The
entire section is hidden when the recipe has no tags. Names come directly from
the current recipe response, so switching recipes replaces the displayed tags
without separate tag state or an additional API request.

Tests cover populated and empty sections and switching recipes. All 346 mobile
tests across twenty-two suites, TypeScript, and whitespace checks pass. Android
checks verified wrapping with multiple/long names, hiding the empty section,
and showing only the current recipe's tags. Tag editing is outside this milestone.

## Recipe detail images

Recipe detail displays a saved image below the description at full width with a
16:9 aspect ratio and cover cropping. Its accessible label includes the recipe
title. Null, empty, and whitespace-only image URLs render no image block.

A failed image is replaced with `Recipe image unavailable.` while the recipe
content remains usable. Image failure state is separate from recipe-loading
errors and resets when loading a recipe, so one failed image does not hide the
next recipe's image.

Tests cover display, missing/blank URLs, failure feedback, and failure isolation
when changing recipes. All 296 mobile tests across twenty suites, TypeScript,
and whitespace checks passed. Android verification covered image display and
cropping, absent-image layout, broken-image fallback, and opening another recipe
with a working image.

Library cards now hide missing, blank, and failed images without a fallback
message or reserved image area. Each mounted card records the URL that failed;
a different URL can load without a reset effect, while the same failed URL is not
retried for that mounted card. Card text and navigation remain available.

Card tests cover blank URLs, failed-image removal, continued navigation, and
replacement URLs. All 300 mobile tests across twenty suites, TypeScript, and
whitespace checks passed. Android checks verified compact missing/failed-image
cards, working images, and navigation after image failure.

## Favorite selection during manual creation

A labeled Favorite switch appears above Save in a horizontal row, with the label
on the left and switch on the right. It starts off and submits an explicit
is_favorite boolean. Form values require that boolean; the API request type keeps
it optional because the backend defaults omitted values to false.

Failed saves preserve the selection for retry. Form tests cover default false,
toggling on and back off, and retry preservation. Existing API/navigation tests
verify forwarding and serialization. All 302 mobile tests across twenty suites
and TypeScript passed before the final row styling. Android checks verified
saving favorites, library/detail indicators, toggling off, and failed-save retry.
The subsequent horizontal-row styling has not yet been separately verified on device.

## Tag-list API foundation

`src/types/tag.ts` defines TagResponse (string id and name) and TagListResponse
(an items array). `listTags(token)` in `src/api/tags.ts` requests GET /tags with
the supplied Bearer token and returns the current user's tags. The backend
performs ownership filtering; the helper sends no user ID and does not read or
write token storage.

An empty items array is a valid result. An undefined response throws
`Expected a tag list response`; API and network errors propagate unchanged.
The generic response type provides compile-time typing, not runtime validation
of JSON.

Six mocked tests cover populated/empty results, a missing response, and
unauthorized, server, and network errors. All 308 mobile tests across twenty-one
suites and TypeScript checks passed. The helper is now connected through the
tag-loading service and creation-screen integration described below. Tag-picker
UI and tag creation remain separate work.

## Available tags on recipe creation

`loadTags()` in `src/tags/tag-service.ts` reads the stored access token and calls
listTags. Missing credentials reject before an API request; storage and API
failures propagate unchanged.

The creation screen loads tags on mount and displays a searchable Tags section
inside the same ScrollView as the recipe form. Loading, empty, and safe
error/retry states remain local to this section. Retrying increments an effect
dependency; an active flag guards late state updates without cancelling requests.

Search matches tag names locally, ignoring case and surrounding query spaces
while preserving the typed text. Blank searches show no suggestions. Matching
unselected tags are filtered before limiting suggestions to five; an unmatched
query shows “No matching tags.” Selecting a suggestion clears the search and
adds a removable chip. Both suggestions and selected chips use wrapping rows.
Buttons expose explicit select/remove accessibility labels.

The screen tracks selected IDs and combines their names with the form values
when saving. The API expects `tags: string[]`; the screen sends an empty array
when nothing is selected. Search text and removed tags are never submitted.
The form and selections remain intact after a failed save. Tag loading failures
do not block recipe entry or saving. Inline tag creation is described below.

All 324 mobile tests across twenty-two suites, TypeScript, and whitespace checks
pass. Coverage includes search limits, selection/removal, request serialization,
and failed-save preservation. Android checks verified selection, removal,
selected-chip wrapping, saving with and without tags, and failed-save retry.
Suggestion and selected-chip wrapping were subsequently verified on Android during the picker extraction.

## Reusable searchable tag picker

`src/tags/searchable-tag-picker.tsx` renders the controlled search input,
matching suggestions, selected chips, and empty messages. Props supply available
tags, selected IDs, search text, and callbacks. Matches are derived from these
props rather than stored in additional state. The component preserves the
existing labels, five-result limit, and wrapping styles.

The creation screen retains selection/search state, loading/retry, inline tag
creation, and recipe saving. Its callbacks clear search after selection and
clear creation errors when typing. `searchDisabled` disables only the search
input during tag creation, preserving existing behavior.

All 450 existing mobile tests across twenty-eight suites, TypeScript, and
whitespace checks pass. Android verified searching, selection/removal, chip
wrapping, and inline creation. This extraction prepares reuse in recipe editing;
saved-recipe tag editing is described below.

## Editing saved recipe tags

RecipeEditScreen loads available tags independently of the recipe. Tag failures
show local retry feedback while other fields remain editable; retry keeps the
form mounted. Active flags prevent stale responses from updating state.

Once both loads succeed, saved tag names are matched to available IDs. Null
selection state means initialization is pending; an empty array means no tags
are selected. If any saved name cannot be matched, the picker stays hidden with
retry feedback so saving other fields does not silently remove tags.

The shared picker supports searching, adding, and removing existing tags.
Saving includes selected names only when initialization is complete and tag data
is ready. An explicit empty array removes all tags; otherwise the tags property
is omitted. Search text is never implicitly selected. Failed saves retain
selections, and screen-level saving state disables search and both chip actions.
The creation screen retains its separate search-only disabling behavior.

KeyboardAvoidingView keeps the edit form accessible with the keyboard open.
The edit route supplies header height; direct screen renders default to zero.

All 465 mobile tests across twenty-nine suites, TypeScript, and whitespace checks
pass. Android verified prefilling, adding/removing and clearing tags, failure/retry,
pending controls, tag-load failure with preserved form edits, keyboard access,
and the existing creation flow. Temporary delay/error simulations were removed.
Inline creation in editing and shared tag loading are described below.

## Shared available-tag loading

`useAvailableTags` owns available tags, loading/error state, retry, and request
cleanup for both creation and editing. An optional reload key triggers a fresh
load; editing supplies recipeId. Starting a load clears old tags and errors.
Active guards cover success, failure, and finally so stale requests cannot
replace current data or prematurely clear loading state.

Creation calls addTag after a successful creation request. Its functional update
preserves consecutive additions. Search, selected IDs, creation requests, and
saving remain in their screens. Editing also retains saved-name matching errors,
combining them with the hook's loading error for display and safe submission.
Each hook call owns independent state; this is shared logic, not a shared cache.

All 472 mobile tests across thirty suites, TypeScript, and whitespace checks pass.
Hook tests cover empty/populated results, retry, consecutive additions, reloads,
and stale success/failure handling. Android verified creation, inline tag
creation, edit prefilling/persistence, and loading failure/retry without losing
form edits in either flow.

## Inline tag creation while editing

Recipe editing offers Create for trimmed, nonblank names of at most 50 Unicode
code points without a case-insensitive exact match in available tags. Success
appends the returned tag through useAvailableTags.addTag, selects its ID, and
clears search without saving the recipe or losing other edits.

Creation shows local pending feedback, specific duplicate feedback for HTTP 409,
and a generic message for other failures. Search changes and creation retry
clear the error; recipe reset clears it too. Failed creation preserves search,
selections, and recipe fields. Search, chips, and Create are disabled during
creation or recipe saving. RecipeEditForm's saveDisabled prop prevents submission
during creation while other form fields remain editable.

Tags persist independently: leaving without saving keeps the new tag available
but does not attach it to the recipe. All 480 mobile tests across thirty-one
suites, TypeScript, and whitespace checks pass. Android verified creation and
selection, saving, failure/retry, conflicting-action locks, and independent tag
persistence. Temporary delays/debugging code were removed. Shared creation logic is now extracted as described below.

## Shared tag-creation logic

Both creation and editing use useTagCreation for trimmed-name eligibility,
Unicode length validation, duplicate checks, pending state, safe error feedback,
and the saveTag request. Eligibility is independent of disabled/pending state
so a valid Create action remains visible while disabled. Screens retain search,
selection, rendering, and an onCreated callback that appends/selects the returned
tag. The stable clearTagCreateError callback supports search/reset handling and
is included in the edit screen's recipe-loading effect dependencies.

All 492 mobile tests across thirty-two suites, TypeScript, and whitespace checks
pass. Android verified both flows, creation/selection, failure/retry, and preserved
form edits. Temporary verification delays were removed.

The creation-screen save-lock follow-up is implemented: tag search, selection,
removal, and Create disable while saving a recipe. Saving state also guards
useTagCreation requests. A finally block restores controls after failure without
losing search text or selections, so changes made before retry are submitted.
The form's press callback starts submission without returning its promise,
allowing pending-request tests to inspect controls before settling the request.

All 493 mobile tests across thirty-two suites, TypeScript, and whitespace checks
pass. Android verified disabled controls during saving, preserved state after
failure, and saving updated selections on retry. Temporary delays are removed.

## Inline tag creation

The picker offers an explicit Create action for a trimmed, nonblank name of at
most 50 Unicode code points when no loaded tag has the same name ignoring case.
The search input remains available even when the user has no tags. Trimming
preserves the typed input; the saved name retains its case.

`createTag(token, name)` posts `{ name }` to `/tags`, rejects a missing response,
and propagates API errors. `saveTag(name)` supplies the stored token, rejecting
missing credentials and preserving storage failures. The backend scopes creation
to the authenticated user.

On success, the picker appends the returned tag, selects its ID, and clears
search. While creation is pending, search editing, Create, and recipe saving are
disabled. The form remains mounted and its fields are preserved. A duplicate-name
409 gets specific feedback; other failures get a safe generic message. Editing
or retrying clears creation errors, which are separate from tag-loading errors.

Tags persist independently of recipe saving. Leaving without saving the recipe
does not delete a newly created tag; it remains available on the next visit.

All 343 mobile tests across twenty-two suites, TypeScript, and whitespace checks
pass. Android checks verified creation with and without existing tags, validation,
automatic selection, pending controls, failure/retry preservation, recipe
attachment, and tag persistence after leaving without saving.

## Secure token storage

`src/auth/token-storage.ts` wraps Expo SecureStore with three operations:

- `saveAccessToken(token)`: persist the access token.
- `getAccessToken()`: return the stored token, or null when none exists.
- `removeAccessToken()`: delete the local token.

All operations use the fixed key `recipe-library.access-token`. Storage errors
propagate to the caller; a read failure is not treated as a missing token.
Removing the local token does not revoke it on the backend. Store only access
tokens, not passwords, and never log token values or put them in public
environment variables.

The SecureStore dependency and Expo config plugin are registered. Seven mocked
storage tests cover saving, reading, absence, and failures. The full mobile suite
has 144 passing tests across eighteen suites; TypeScript checking also passes.

```bash
npm test -- token-storage.test.ts --runInBand
```

Mocked tests do not verify native device storage. Login and restart restoration
and sign-out persistence were separately verified on Android. Remaining work includes
device restoration error/retry verification, handling expiry during later API requests,
and automatic authorization headers.

## CI and merge requirements

Mobile CI runs on pull requests targeting main and pushes to main, using Node
24, `npm ci`, `npm test -- --ci --runInBand`, and `npx tsc --noEmit`.
PR #41 passed both workflows and is merged. Main-branch protection requires
`Tests, Ruff, and mypy` and `Mobile Tests and TypeScript`, with branches up to
date before merging. Protection applies to administrators too. These settings
were verified through GitHub; they are repository settings, not workflow YAML.
Neither workflow uses path filters, so required checks run for every PR to main.

## Dependency follow-up

The generated SDK 57 starter reported 14 moderate affected packages, tracing
to `uuid` and `decode-uri-component`. Re-audit this app's dependency tree before
release and review compatible fixes. Do not blindly run `npm audit fix --force`:
the starter audit proposed incompatible Expo downgrades.

## Planned screens

```text
app/index.tsx                 Recipe Library
app/import.tsx                Import Recipe
app/import-preview.tsx        Import Preview / Edit Recipe
app/recipes/[id].tsx          Recipe Detail / Cooking View
app/recipes/[id]/edit.tsx     Edit Recipe
app/settings.tsx              Settings / Account
```

## Editing recipe instructions

The edit form prefills saved instructions and supports editing, adding, and
removing individual multiline rows. Stable local row IDs preserve input identity
across removal; existing section titles are retained and new rows have no section.
Submission trims text, omits blank rows, then numbers remaining steps from one.
Removing every row sends `steps: []` to clear instructions. An omitted API field
leaves them unchanged. Passing saved steps into the form prevents unrelated edits
from accidentally clearing instructions.

Step inputs and Add/Remove controls disable during saving. Failed saves restore
controls and preserve entered text for correction and retry. The shared
RecipeFormTextRow accepts an optional disabled flag, defaulting to false.

All 504 tests across 33 suites and TypeScript pass. Android verification covered
prefilling, editing/add/remove, clearing and reopening, pending/failure behavior,
and keyboard/scrolling access with multiline steps. Reordering, section editing,
and ingredient editing/parsing/scaling remain separate work.

## Editing recipe tips

The edit form prefills saved tips in individual multiline rows with add/remove
controls and stable local IDs. Submission trims text, omits blank rows, and
assigns consecutive positions. The update request accepts optional tips: omission
preserves stored tips, while an empty array clears them. Prefilling protects saved
tips when users edit only another field. Recipe tips remain separate from personal
notes.

Tip controls disable during saving. Failure preserves the entered text and restores
controls so users can correct and retry. Newly added tip and instruction rows
request autofocus; saved rows do not. Stable IDs identify new rows even after
removing all existing rows.

All 515 mobile tests across 34 suites, TypeScript, and whitespace checks pass.
Android verification covered prefill, title-only preservation, edit/add/remove,
clearing and reopening, pending/failure recovery, multiline keyboard access, and
autofocus for new steps and tips. Native focus and visibility were verified on
Android rather than inferred from Jest assertions.

## Editing recipe ingredients

Saved ingredients prefill individual rows with stable IDs, add/remove controls,
and autofocus for newly added inputs. Each row retains a saved ingredient snapshot
alongside editable text. Submission uses formatEditedIngredients to trim text,
filter blank rows, and assign consecutive positions without mutating the draft.

Unchanged text preserves parsed metadata, including decimal quantity strings.
Changed text clears quantity, quantity text, unit, name, and preparation, and sets
parse_status to unparsed. Existing is_optional and scale_locked flags are retained;
new ingredients use null parsed fields and false flags. Comparing trimmed text
avoids discarding metadata for surrounding whitespace alone. Reverting text before
saving restores the original metadata through the retained snapshot.

The screen passes saved ingredients into the form so unrelated edits preserve
them. An omitted API ingredients field leaves stored ingredients unchanged; an
empty array clears them. Controls disable while saving, and failed saves preserve
entered text and snapshots for correction/retry.

All 536 mobile tests across 36 suites, TypeScript, and whitespace checks pass.
Android verified prefill, title-only preservation, edit/add/remove, clearing and
reopening, new-row focus/keyboard access, and pending/failure recovery. Temporary
verification delays were removed. Parsing, scaling controls, flag controls, and
shared row-state extraction remain separate work. Deliberate edits replace saved
base text; parsing/scaling must not overwrite it. Original import snapshots and
version history are not required.

## Shared creation/editing row state

useFormTextRows now accepts typed initialRows and a createRow factory. It owns
lazy initialization, stable IDs, and add/remove/text-update operations while
preserving caller-specific metadata. Creation explicitly starts each section
with one blank row; editing starts with saved ingredients, steps, or tips.
Ingredient snapshots and step section titles remain intact when text changes.
Initial rows seed state only on mount; new prop arrays do not overwrite drafts.

Forms retain formatting, validation, saving, and autofocus decisions. All 540
mobile tests across 37 suites, TypeScript, and whitespace checks pass. Android
verified creation and editing, row add/remove, new-row focus, saved values, and
failed-save preservation.

The separate creation-form saving fix is described below.


## Creation-form controls during saving

Recipe creation now disables all text inputs, ingredient/step/tip row inputs and
Add/Remove buttons, and Favorite while isSubmitting is true. Failure restores
controls without clearing the draft, allowing correction and retry. Save retains
its existing disabled-or-submitting guard. The external disabled prop continues
to block submission during tag creation while recipe fields remain editable.

All 541 mobile tests across 37 suites, TypeScript, and whitespace checks pass.
The regression test checks pending controls, preserved values, and correction
before retry. Android verified pending controls, failure recovery, successful
retry, and editable fields during tag creation. Temporary delays were removed.

## Import-preview API foundation

Typed import requests accept a URL and optional import_as_copy choice. Preview
responses retain the backend's snake_case fields, nullable draft/parser/existing
recipe ID, warnings, and next actions. RecipeImportDraft reuses recipe detail
fields without an ID, preserving decimal strings and structured ingredient data.
These types describe the JSON contract; they do not validate JSON at runtime.

previewRecipeImport posts to /imports/preview with a supplied bearer token and
rejects missing responses. loadImportPreview retrieves the stored token and
rejects a missing token before making the request. Storage and API errors
propagate unchanged. Success and partial outcomes provide drafts; blocked, failed,
and duplicate outcomes remain responses for the UI to interpret. A duplicate is
not automatically retried as a copy: that choice belongs to the user.

All 563 mobile tests across 39 suites, TypeScript, and whitespace checks pass.
This milestone adds API/service groundwork only; URL entry, preview editing,
fallback actions, and import saving remain separate UI/API milestones. No new
Android UI or live import flow was verified in this PR.

## URL entry and read-only import previews

Authenticated users can open Import recipe from the library. The URL form keeps
entered text intact, validates HTTP/HTTPS on submission, and sends the trimmed
original string. Pending requests disable the controls; request failures show
safe feedback and preserve the URL for correction/retry.

The screen clears the previous result before each request. It displays status
feedback and warnings, plus the draft title, ingredient text, and numbered steps
for success/partial results. Blocked, failed, and duplicate outcomes display
feedback without a draft. These outcomes are distinct from HTTP/network errors.

The protected import route supplies header height for keyboard avoidance. Safe
area handling and a scrollable preview keep longer results accessible. All 583
mobile tests across 41 suites, TypeScript, and whitespace checks pass. Android
verified navigation/Back, URL validation and correction, preview content/warnings,
keyboard scrolling, clearing prior results, and request failure/retry.

Draft editing and saving are now integrated as described below.

## Import fallback actions

The import screen offers actions explicitly returned in `next_actions`. Duplicate
results can open an existing recipe when a usable ID and navigation callback are
available. Failed/blocked results can open a blank manual creation form. The route
uses push navigation so Back preserves the submitted URL and preview.

Open source URL opens the submitted URL associated with the preview, even if the
input has since changed. Link-opening errors have separate safe feedback, cleared
on retry or a new preview request. Warnings repeating the status message are
filtered after trimming; other warnings remain visible.

All 598 mobile tests across 41 suites, TypeScript, and whitespace checks pass.
Android verified fallback navigation/Back, source links and retained previews,
and a single duplicate notice.

## Import as copy

When `next_actions` offers `import_as_copy`, users can explicitly request a fresh
preview with `import_as_copy: true`. The request uses the submitted URL associated
with the duplicate result, even if the URL input has since changed. This bypasses
duplicate detection; it does not save a recipe or clone the stored recipe.

While the copy request is pending, the URL form and fallback actions are disabled.
The form combines its own submission state with an optional external disabled
prop. Request errors preserve the duplicate preview and display safe copy-specific
feedback. Retrying clears that feedback; submitting a normal preview clears it
as well. Returned results replace the preview, and controls re-enable on completion.

All 602 mobile tests across 41 suites, TypeScript, and whitespace checks pass.
Android verified copy previews, submitted-URL preservation, pending controls,
failure/retry, and clearing copy feedback for a new preview. Copy requests produce
a fresh preview that can then be reviewed and saved.

## Import-save API foundation

`saveRecipeImport` posts a reviewed `RecipeCreateRequest` to
`/imports/{importId}/save` with a supplied bearer token. It returns the saved
`RecipeDetailResponse`, rejects a missing response, and propagates API errors.
`saveImportDraft` retrieves the stored token, rejects missing credentials before
requesting, and forwards the import ID and payload unchanged. Storage errors
also propagate to the caller.

Import saving uses the same backend payload schema as manual creation, but its
endpoint checks import ownership/status, preserves trusted source attribution,
and links the saved recipe to the import log. The returned recipe supplies its
server-assigned ID and saved values for later UI integration.

All 618 mobile tests across 41 suites, TypeScript, and whitespace checks pass.
This milestone adds API/service support only; draft editing, save controls, and
post-save navigation are integrated in the editor milestone below. No new Android verification is required
for these helpers.

## Reviewed import payload adapter

`formatImportDraft` maps reviewed RecipeEditFormValues into RecipeCreateRequest.
It preserves reviewed ingredients, steps, tips, and favorite state, converts null
scalar values to undefined for creation, and retains source metadata and tags from
the draft. Cleared fields never fall back to their original draft values.

RecipeIngredientInput and RecipeCreateStep require core position/text fields and
allow optional metadata. Manual creation can continue sending minimal rows while
import saving retains parsing fields, flags, and step sections. API coverage checks
that this metadata survives JSON serialization. The adapter does not revalidate,
reparse, mutate inputs, or save a recipe; the import editor uses it before saving.

All 622 mobile tests across 42 suites and TypeScript pass. No new Android check
is needed for this payload-only milestone.

## Imported-draft editing and saving

Success/partial previews prefill RecipeEditForm on the import screen. Reviewed
values pass through formatImportDraft and saveImportDraft with the current import
ID. The form uses Save recipe wording and import-specific failure feedback while
existing recipe edits retain their defaults. Existing-tag controls are described below.

Saving disables competing preview/fallback actions and form controls. Failures
preserve edits and warnings, restore controls, and allow retry. Successful saves
pass the recipe ID to the route, which replaces the editor with detail; Back returns
to the library, whose focus reload shows the saved recipe.

All 626 mobile tests across 42 suites, TypeScript, and whitespace checks pass.
Android verified prefilled editing, saved content/source attribution, Back/library
refresh, pending controls, failure/retry preservation, and keyboard access.

## Imported-draft existing tags

Success/partial drafts support searchable selection and removal of existing tags.
Draft tag names initialize selected IDs after successful loading and complete
matching. Saving submits selected names; removing every tag explicitly submits [].
Loading/matching failures preserve the original draft tags and allow recipe saving.
Retry reloads only tags, keeping recipe edits mounted. Saving disables tag search,
selection/removal, and retry; failures preserve selections and search for another
attempt. New previews reset tag state. Inline tag creation is described below.

Android verified selection/clearing, saving, pending controls, failure preservation,
and tag-loading retry without losing recipe edits. Temporary simulations were removed.

Verification: all 641 mobile tests across 43 suites, TypeScript, and whitespace checks pass.

## Recipe edit tag retry during saving

Retry tags is disabled while recipe changes are saving, and the handler guards
against both saving and an existing tag load. After a save failure, users can retry
tag loading without losing recipe edits or reloading the recipe. A regression test
covers pending-save blocking and recovery. Android verification passed; temporary
failure simulation was removed.

Verification: all 642 mobile tests across 43 suites, TypeScript, and whitespace checks pass.

## Inline tag creation for imported drafts

The import screen reuses useTagCreation to validate new names and show creation
feedback. Successful creation adds the returned tag to the available list, selects
its ID, and clears search. Saving includes its name alongside other selections.
Tags persist independently, even if the recipe is never saved.

During creation, tag controls, recipe saving, and competing preview actions are
disabled; recipe fields remain editable. Failures preserve edits/selections and
allow correction or retry. Search changes and replacement previews clear old
creation feedback. Android verified creation/saving, pending controls, failure/retry,
and preview reset. Temporary delays and simulated failures were removed.

Verification: all 648 mobile tests across 44 suites, TypeScript, and whitespace checks pass.

## Notes-loading API and service

`NoteResponse` matches the backend's `id` and `note` fields. `listNotes(token,
recipeId)` requests `GET /recipes/{recipeId}/notes` with the supplied bearer token
and returns a plain array. An empty array means no notes; an undefined response
raises an error. Request errors propagate unchanged.

`loadNotes(recipeId)` retrieves the stored access token and rejects missing
credentials before requesting. Storage and API failures propagate to callers.
Recipe ownership remains enforced by the backend. Notes are personal records,
separate from recipe tips. Display integration is described below; mutation
helpers remain future work. This API-only milestone required no Android check.

Verification: all 662 mobile tests across 46 suites, TypeScript, and whitespace checks pass.

## Personal notes on recipe detail

Recipe detail displays a read-only Personal notes section after Source tips.
RecipeNotesSection owns independent loading, empty, and safe error/retry feedback;
notes failures do not hide the recipe, and retry reloads only notes. Cleanup guards
prevent stale requests from changing data, errors, or loading state.

The section unmounts when detail loses focus. Detail clears its loaded recipe on
blur and refreshes it on return before mounting notes again, preventing duplicate
notes requests. The parent controls mounting based on focus; the notes section
loads on mount or recipe change and ignores pending results after cleanup. Notes remain
separate from source tips; creation/editing/deletion controls are outside this PR.

Android verified populated/empty notes, local failure/retry with readable recipe
content, switching recipes, and returning from edit. Temporary simulation removed.

Verification: all 673 mobile tests across 48 suites, TypeScript, and whitespace checks pass.

## Note-creation API and service

`createNote(token, recipeId, note)` posts `{ note }` to
`/recipes/{recipeId}/notes` with bearer authorization and returns the saved
NoteResponse. It rejects a missing response and propagates request failures.
`saveNote(recipeId, note)` retrieves stored credentials, rejects a missing token
before requesting, and forwards the recipe ID and text unchanged. The returned
server ID and text will let the future UI display the saved note without a refetch.

Trimming and validation belong to the form; the backend enforces recipe ownership
using the authenticated user and recipe ID. Tests cover serialization, response
identity, missing responses/credentials, storage failures, and API/network errors.
This milestone does not connect a form, so no Android check is required.

Verification: all 687 mobile tests across 48 suites, TypeScript, and whitespace checks pass.

## Note-update API and service

`updateNote(token, recipeId, noteId, note)` sends unchanged `{ note }` text through
`PATCH /recipes/{recipeId}/notes/{noteId}` with bearer authorization. It returns
the updated NoteResponse and rejects an undefined response.
`saveNoteChanges(recipeId, noteId, note)` retrieves stored credentials, rejects a
missing token before the request, and delegates to updateNote. Storage and request
failures propagate unchanged. The backend checks note membership and ownership.

Tests cover the specific note URL, method, credentials, serialization, response
identity, missing responses/tokens, storage failures, and API/network failures.
Editing controls and list updates are described below.

## Adding personal notes from recipe detail

RecipeNoteForm appears after notes load successfully. It preserves typed text,
rejects blank input, and submits trimmed text while retaining internal line breaks.
Input and Add note disable while saving. Success clears the input; failure shows
safe feedback and retains the original text for correction/retry.

RecipeNotesSection calls saveNote and appends the returned note without refetching
or replacing existing notes. The empty message disappears after the first addition.
The detail route supplies header height to the keyboard-avoiding scroll layout,
keeping multiline input and submission reachable while typing.

Android verified validation, adding/persistence, pending controls, failure/retry,
and keyboard access. Temporary save failure and delay were removed.
Deleting notes remains separate work.

Verification: all 701 mobile tests across 50 suites, TypeScript, and whitespace checks pass.

## Editing personal notes from recipe detail

Each saved note has an Edit action. One editor opens at a time with the saved text;
other Edit actions disable until it closes. The multiline input preserves typed
whitespace and validates/trims only on submission. Save and Cancel, along with the
input, disable during a pending update. Failed saves show safe feedback and retain
edits for retry or cancellation.

RecipeNotesSection calls saveNoteChanges, replaces only the matching note with the
returned object using the latest list state, and closes after success. Cancel
leaves the saved list unchanged. Neither action reloads notes. The creation form
stays mounted so an unsaved new note survives opening and closing an editor.

Android verified prefill, cancellation, saving/reopening, blank validation,
pending controls, failure/retry, keyboard access, and note layout. Temporary
failure/delay code was removed. Note deletion remains a separate milestone.

Verification: all 728 mobile tests across 52 suites, TypeScript, and whitespace checks pass.

## Note-deletion API and service

`deleteNote(token, recipeId, noteId)` sends an authenticated DELETE to
`/recipes/{recipeId}/notes/{noteId}` without a body. A successful 204 response
resolves without a value; unlike create/update, no response object is required.
`removeNote(recipeId, noteId)` retrieves stored credentials and rejects a missing
token before making a request. It returns the deletion promise, preserving both
completion timing and error propagation.

Tests cover routing, authorization, no-content success, missing credentials,
storage failures, and API/network errors. Confirmation controls and removing the
note from the displayed list remain a separate UI milestone. No new Android
verification is required for this API/service-only change.

Verification: all 740 mobile tests across 52 suites, TypeScript, and whitespace checks pass.

## Deleting personal notes from recipe detail

Delete opens an inline confirmation beneath the selected note. Cancel leaves the
list unchanged. Edit/Delete actions are disabled while an editor or confirmation
is open. Confirm awaits removeNote before filtering that note from the latest
list; no refetch is needed. The final deletion restores the empty state.

The confirmation disables both buttons and shows Deleting… during the request.
Failures keep the note visible with safe retry feedback. Cancel/reopen clears the
old error. The creation form remains mounted so unsaved new-note input survives.

Android verified confirmation, cancellation, deletion, the final-note empty state,
creation-input preservation, blocked actions, pending/failure/retry behavior, and
long-note layout. Temporary failure/delay code was removed.

Verification: all 753 mobile tests across 54 suites, TypeScript, and whitespace checks pass.

## Recipe-deletion API and service

`deleteRecipe(token, recipeId)` sends DELETE to `/recipes/{recipeId}` with bearer
authorization and no request body. HTTP 204 resolves without a value.
`removeRecipe(recipeId)` retrieves stored credentials, rejects null before making
a request, and returns the deletion promise. Storage and request failures propagate.
The backend enforces recipe ownership; the service has no navigation responsibility.

Tests cover the specific recipe path, authorization, no-content success, missing
credentials, storage errors, and API/network failures. Confirmation, pending/error
feedback, and navigation after success remain a separate UI milestone. No new
Android verification is required for this API/service-only change.

Verification: all 765 mobile tests across 54 suites, TypeScript, and whitespace checks pass.

## Deleting recipes from detail

Delete recipe opens inline confirmation naming the recipe and explaining that its
personal notes will also be removed. Cancel preserves note input and open editors.
During confirmation, recipe editing, favorite changes, and note controls disable.
The confirmation shows Deleting… and disables both buttons while the request runs;
failure preserves the screen with safe feedback and retry.

Pending note creation, editing, or deletion blocks Edit recipe and Delete recipe.
A counter keeps these blocked until all overlapping note requests settle. Favorite
updates remain available during note requests, but also block recipe deletion while
pending. Success dismisses detail to the library, which refreshes on focus; Back
does not reopen the deleted recipe. Direct entry follows the same destination.

Android verification is complete and temporary delays are removed. The user reports
passing tests and TypeScript checks. The focused detail-deletion suite passed all
14 tests after adding coverage for the Edit recipe lock.
