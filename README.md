# Service Board

A MERN status page. Not a monitoring tool.

When a product breaks, thousands of customers hit refresh and assume it is their own connection. A status page answers the only question they have: **is it me, or is it you?** One page that says "we know, we are on it" is the cheapest way to stop that panic.

**Live demo:** https://service-board-swart.vercel.app/

![The status board showing all three services operational](docs/screenshots/01-operational.png)

## Try it out yourself

1. Open the live board. Three services, all operational.
2. Click **PAYMENTS API** to open its incident history.
3. Under **OPEN INCIDENT**, enter a title, set severity to **critical**, and submit.
4. The headline changes to MAJOR OUTAGE, the service turns red, and uptime drops.
5. Add a note to the incident. It appears on the card with its timestamp.
6. Hit **RESOLVE**. The service returns to operational and the headline clears.
7. Refresh. Everything you did is still there, because it is in MongoDB, not in memory.

Step 4 is what the product exists for:

![The board during a critical incident, showing MAJOR OUTAGE, a red service, and an open incident with a note](docs/screenshots/02-outage.png)
## What it is, and what it is not

It does not detect outages. Nothing in this codebase probes a service or watches a metric.

Incidents arrive two ways, both of which are how real status pages work:

1. **Manually.** An engineer opens an incident, posts updates as they investigate, resolves it.
2. **Automatically.** A monitor such as UptimeRobot or Datadog is pointed at `POST /api/incidents` and resolves through `POST /api/incidents/:id/resolve` when the check recovers.

A status page is the communication layer. Detection is a separate system that feeds it, and claiming otherwise would be the easiest thing in this document to disprove.

## How it works

```
Browser
   |  React 18 SPA (Vite build, served as static assets)
   |
   |  /api/*  (JSON over fetch)
   v
Express app  (server/src/app.js)
   |
   +-- middleware/userHeader.js     identity placeholder
   +-- routes/                      HTTP layer, validation, status codes
   +-- domain/health.js             red or green, decided in one place
   +-- domain/dailyMetrics.js       30 day strip and uptime
   +-- models/                      Mongoose schemas
   |
   v
MongoDB Atlas
```

Three rules hold it together.

**Routes never decide health.** `domain/health.js` is the only place that decides red versus green. Routes read incidents and ask the domain.

**Metrics are computed on the server.** The client renders what it is given. This is why the numbers do not drift between refreshes.

**Validation lives at the edge.** Every route rejects bad input with a 400 before it reaches the database.

The board renders live data from Atlas, never a hardcoded snapshot.

### Two entry points

The same Express app runs as one process locally and as a serverless function on Vercel.

- `server/src/server.js` connects to Mongo and listens on a port. Used locally and on any long lived host.
- `api/index.js` exports a `(req, res)` handler. It caches the Mongoose connection on `global` so warm invocations reuse it, then hands the request to the same app.

Both run the identical `app.js`. The only difference is who owns the process.

### Data model

**Service** holds `name`, a generated `slug`, and `description`.
**Incident** holds `title`, `severity` (low, medium, high, critical), `status` (investigating, identified, monitoring, resolved), a reference to its service, a denormalised `serviceName`, `createdBy`, and `resolvedAt`.

**IncidentUpdate** holds the note text, its author, and its incident reference. Notes live in their own collection so an incident can accumulate history without growing its own document.

Resolving the last open incident on a service returns it to operational immediately, with no cached state to invalidate:

![The same board after resolving, back to all systems operational](docs/screenshots/03-recovered.png)

### Design decisions

**Metrics moved to the server.** The first version merged incident data in the client to build the strip and uptime. It drifted: the strip painted days red from severities that had already been resolved, and uptime changed between refreshes with no data change. Moving both into `domain/dailyMetrics.js` fixed the drift and made them testable without a browser.

**Each day is judged at its own point in time.** A past day is evaluated at the end of that day; today is evaluated as of now. That is what lets today flip from red to green the moment the last incident resolves, without rewriting what happened yesterday.

**Uptime uses a fixed window.** The window runs from the start of the day 29 days ago to the end of today, and an unresolved incident counts as downtime through the end of today. The figure therefore responds immediately when an incident opens (99.87% to 98.15% in testing) and recovers when it is resolved, but does not drift on refresh.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Liveness probe. Returns `{ status: 'ok' }` |
| `GET` | `/api/board` | Everything the page needs: services with health, the 10 most recent incidents with notes, and 30 day metrics |
| `GET` | `/api/services` | List services |
| `GET` | `/api/services/:slug` | One service |
| `POST` | `/api/services` | Create a service |
| `PATCH` | `/api/services/:id` | Rename or re-describe a service |
| `GET` | `/api/incidents?service=<slug>` | Full incident history for one service, with notes |
| `POST` | `/api/incidents` | Open an incident |
| `PATCH` | `/api/incidents/:id` | Move an incident between investigating, identified and monitoring |
| `POST` | `/api/incidents/:id/resolve` | Resolve an incident and stamp `resolvedAt` |
| `POST` | `/api/incidents/:id/updates` | Add a note to an incident |

Errors always come back as `{ "error": "message" }` with a matching status code. Stack traces are only included when `NODE_ENV=development`.

## Run locally

Node.js 18 or newer, plus a MongoDB database. Atlas free tier is enough.

```bash
git clone https://github.com/ashazalikhan/service-board.git
cd service-board
```

Create `server/.env`:

```
MONGODB_URI=mongodb://...
PORT=3001
```

On Atlas free tier, add `0.0.0.0/0` to the project's IP access list or the connection will time out.

```bash
cd server && npm install
npm run seed
```

The seed drops the database and creates three services with two incidents, so the board has something to show.

Development, two terminals:

```bash
# terminal 1
cd server && npm run dev                 # http://localhost:3001

# terminal 2
cd client && npm install && npm run dev  # http://localhost:5173
```

Vite proxies `/api` to port 3001, so the browser only ever talks to one origin.

Production build, one process:

```bash
cd client && npm run build
cd ../server && npm start                # http://localhost:3001 serves the API and the UI
```
`server/src/app.js` serves `client/dist` as static assets and falls back to `index.html` for any non API GET, so the whole app runs on one port.

## Verify the build

```bash
cd server && npm test
```

| File | Covers |
| --- | --- |
| `phase2.test.js` | Health logic: green with no incidents, red with an open one, resolving turns it green and stamps `resolvedAt`, an open incident older than the ten most recent still counts, and `PATCH` to `resolved` is rejected so resolution only happens through the resolve route |
| `dailyMetrics.test.js` | Day strip and uptime: empty days green, a day whose incidents are all resolved green, an open high or critical incident red, an open low or medium incident amber, and uptime stable for the same day |
| `validation.test.js` | Request validation: non string queries, missing fields, empty notes, and unknown paths |

The tests run against an in memory MongoDB, so they need no database and no network.

## How I used Code0

This project used two AI tools and they did different jobs.

**Code0 (VS Code extension)** handled planning and the first phase. I used it to turn a one line idea into a phased plan, then to generate the server scaffold and the client skeleton. Every file it produced was read line by line before commit, and each phase was run and checked before moving on. Phase 1 is the only phase Code0 touched, which is visible in the commit history.

**Cursor** handled the rest: the status board UI, the metrics work, the payload fixes and the Vercel wiring. Inside Cursor I used a stronger model for the design heavy UI and a cheaper one for mechanical edits such as counting fixes and string changes.

I would rather state that split accurately than claim a tool did work it did not do, because the commit history is right there.

### Code0 activities

**1. Planning and the Express server scaffold**

*How it helped:* Code0 turned the idea into a phased plan, then generated the Express app, the Mongoose models for Service, Incident and IncidentUpdate, the health domain function, and the health route.

*What I independently verified:* I read each generated file before committing. The thing I checked hardest was that the red or green decision existed in exactly one place, `domain/health.js`, rather than being duplicated into routes. I then started the server and hit `/api/health` and `/api/services` to confirm the wiring.

*Outcome:* the server ran and returned correct data. Committed as `cb18fd6`.

**2. Vite React client skeleton**

*How it helped:* Code0 generated the Vite and React scaffold, the dev server config, and the proxy to port 3001.

*What I independently verified:* I ran the dev server and confirmed the proxy actually forwarded to the API rather than silently falling back, and that a production build produced working static assets.

*Outcome:* a client that built and served cleanly. Committed as `01f7322`.

**3. API validation tests**

*How it helped:* Code0 read `routes/incidents.js` first, then generated a test file covering every validation path: a missing or non-string `service` query, missing title, severity or service on create, a non-string service reference, empty and whitespace-only notes, and an unknown route. It also covered the happy paths, so the suite could not pass by simply rejecting everything.

*What I independently verified:* Code0's first two drafts were wrong. It assumed a service would already exist, then that `slug` could be passed to `POST /api/services`, when the model generates the slug itself. It found both by reading the route and the model and rewriting. I then read the final file line by line against the routes, confirming every assertion tests behaviour that is actually implemented, and that Code0 changed no route files, which was the instruction. Finally I ran the suite myself: 23 tests, all passing.

*Outcome:* the validation paths are covered by tests rather than being an untested claim in this document. The suite went from 10 tests to 23.

## Known limitations
- **No detection.** Nothing monitors a service. Incidents arrive from a human or from an external monitor calling the API.
- **No authentication.** Anyone who can reach the API can open or resolve an incident. `createdBy` is read from an `X-User` header as a placeholder for real auth. A production status page would restrict writes to staff.
- **The bracketed number next to each service is its total incident count, not its open count.** It reads ambiguously next to an operational service and should either be labelled or changed to open only.
- **`domain/health.js` returns only red or green, but the client shows three states.** The client derives operational, degraded or critical from the incident history itself, so the colour field the board returns per service is unused and should be removed or made authoritative.
- **No pagination.** `/api/incidents?service=` returns a service's full history, and the board caps recent incidents at ten.
- **Uptime counts the remainder of today.** An unresolved incident counts as downtime through midnight, which slightly overstates an incident that opens late in the day.
- **Free tier hosting.** The Vercel function is subject to cold starts and the Atlas cluster is shared free tier.