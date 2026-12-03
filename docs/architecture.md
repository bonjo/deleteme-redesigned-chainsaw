# OctoFit Tracker architecture

OctoFit Tracker is a three-tier application for a school fitness program. The starter code includes API contracts and intentionally incomplete implementation points so you can use GitHub Copilot agent mode in a test-driven loop.

![Three-tier OctoFit architecture](../.github/images/octofit-architecture.svg)

## Tier boundaries

- **Presentation tier**: React 19, Vite, React Router, Bootstrap, and a shared API client in `octofit-tracker/frontend/src`.
- **Logic tier**: Express and TypeScript routes/services in `octofit-tracker/backend/src` expose `/api/*` behavior on port `8000`.
- **Data tier**: Mongoose models and seed data in `octofit-tracker/backend/src/models` and `src/scripts/seed.ts` persist to MongoDB on port `27017`.

## Ports and environment rules

- MongoDB: `27017`
- Express API: `8000`
- Vite frontend: `5173`
- The browser calls relative `/api` paths. Vite proxies them to `http://localhost:8000`, so the unauthenticated API port stays private in Codespaces. `VITE_API_BASE_URL` can override the base URL.

## API contract

| Capability | Method and path | Expected behavior |
| --- | --- | --- |
| Activity tracking | `GET /api/activities`, `POST /api/activities` | List and create valid activity records. POST accepts `userId`, `teamId`, `type`, and `minutes`; `userId` and `teamId` must be well-formed IDs for an existing user and team; otherwise respond with a deliberate 4xx (never a 500 from a cast error). A created activity stores the submitted `user`, `team`, `type`, and `minutes` plus computed `points` and `occurredAt`. |
| Teams | `GET /api/teams`, `POST /api/teams` | List and create teams with members. Created and listed teams keep the submitted `name` and `mascot`. Reject a team without a name with `400`. |
| Leaderboard | `GET /api/leaderboard` | Return teams ordered by the sum of their activity points, highest first. Each entry has `teamName`, `totalPoints`, and a 1-based `rank`. |
| Workout suggestions | `GET /api/workouts/suggestions/:userEmail` | Recommend workouts from recent activity patterns for the matching seeded user's email address. The first suggestion's `focus` matches that user's goal or recent activity, with a `reason` explaining why. An email with no matching user returns a deliberate 4xx (for example, `404`). |

## Implementation decisions

Record your plan here before editing code.

- Presentation tier decision:
  Build route-level React components for activities, teams, leaderboard, and workout suggestions. Each component will use `src/api/client.ts` for URL construction and fetches, render accessible loading/empty/error states, and keep data-fetching separate from presentation markup. Use shared Bootstrap styling and React Router routes for the four capabilities.
- Logic tier decision:
  Keep Express route handlers thin and implement validation and business behavior in explicit service functions in `src/services/octofitService.ts`. Services will translate invalid references and malformed IDs into deliberate 4xx responses, while Mongoose remains responsible for schema-level validation and database operations.
- Data tier decision:
  Define required fields and relationships in Mongoose schemas under `src/models`, with User and Team ObjectId relationships, team membership arrays, and required workout/activity attributes. Seed stable demo records with upserts, preserve unrelated records, and reconcile the demo user's team membership without deleting collections.
- Activity tracking approach:
  Validate `userId`, `teamId`, `type`, and `minutes` before database work. Reject malformed or nonexistent ObjectIds with a 4xx response, create the activity with valid user/team references, and compute positive points and `occurredAt` in the service rather than trusting the client.
- Team management approach:
  Validate team names and mascots through the service and Mongoose schema. Accept an optional members array of existing User ObjectIds, create the team, and expose both created and listed teams with submitted `name` and `mascot` plus member IDs.
- Leaderboard approach:
  Aggregate Activity `points` by team reference, sum the totals, join team names, sort descending, and attach a one-based rank to each returned entry.
- Workout suggestions approach:
  Find a User by the URL-decoded email, examine its recent activity patterns and fitness goal, select matching Workout records, and return a reason tied to the user's run/strength/endurance pattern or goal. Return a 4xx for unknown users.

## Test plan

Run these checks in dependency order. A failure before a later tier has passed usually means the implementation is incomplete at or below that tier.

- Data-tier command: `npm run test:data --prefix octofit-tracker/backend`
  - Meaning: verifies required Mongoose fields and relationships, and that repeated seeding preserves unrelated records while keeping demo memberships current.
  - Expected pass criteria: all data-contract tests pass and both seed runs preserve stable counts and relationships.
- API command: `npm run test:api --prefix octofit-tracker/backend`
  - Meaning: verifies activity/team validation and persistence, leaderboard ordering, and workout recommendation behavior through Express.
  - Expected pass criteria: invalid input is a deliberate 4xx, valid creates and lists return the API shape, leaderboard ranks are correct, and unknown users are rejected.
- Frontend command: `npm test --prefix octofit-tracker/frontend`
  - Meaning: verifies route rendering, API requests, and accessible loading, empty, success, and error states.
  - Expected pass criteria: all four capability views and their state-handling contracts pass without broad or hidden fetch mocks.
- Backend build command: `npm run build --prefix octofit-tracker/backend`
  - Meaning: verifies Express, TypeScript, Mongoose, routes, and services compile as one backend.
- Frontend build command: `npm run build --prefix octofit-tracker/frontend`
  - Meaning: verifies the React, Vite, router, API client, and component bundle compile successfully.
