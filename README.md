# Personal Budget Tracker

**Learning Group 04 · Brief 69 · Backend Development Fundamentals**

People who track expenses by hand can miss spending that crosses a monthly category limit. This project gives each user a private place to manage categories, set monthly budgets and record expenses. It calculates remaining balances and alerts on the server so the dashboard, API and tests use the same rules.

![Monthly overview with sample records](docs/screenshots/06-dashboard.png)

## Features

- Registration, sign-in, JWT authentication, profile updates and sign-out
- Category CRUD with search and sorting
- Monthly budgets and live alerts when spending goes over a limit
- Expense CRUD with description search, date and category filters, sorting and pagination
- INR dashboard with category spending, budget versus actual, progress bars, and recent expenses
- CSV export of all expenses matching the selected filters
- Postman collection, Newman runner and integration tests with real MongoDB

## Run locally

Use Node.js 24 LTS and a running MongoDB instance. The application was tested with MongoDB 7.0.24.

1. Open a terminal in this folder and install the pinned dependencies.

   ```sh
   npm ci
   ```

2. Copy `.env.example` to `.env`. On macOS or Linux use `cp .env.example .env`. In PowerShell use `Copy-Item .env.example .env`.

3. Generate a secret and set `JWT_SECRET` in `.env` to the resulting value.

   ```sh
   node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
   ```

4. Start local MongoDB, or use a MongoDB Atlas cluster.

   - For a local MongoDB Community instance, start its service and keep the sample `MONGODB_URI` if it runs on port 27017.
   - For Atlas, create a database user and allow your current network in the cluster's access settings. Paste the cluster's driver URI into `MONGODB_URI` and set the database name to `personal_budget_tracker`. If your database password includes characters reserved in URLs, encode those characters.

5. Start the server and open [http://localhost:3000](http://localhost:3000). Register an account, then add a category before adding a budget or expense.

   ```sh
   npm start
   ```

| Variable | Purpose |
| --- | --- |
| `PORT` | HTTP port, default `3000` |
| `MONGODB_URI` | MongoDB URI with the application database |
| `JWT_SECRET` | Private random signing secret of at least 32 bytes |
| `JWT_TTL_SECONDS` | JWT lifetime in seconds, default `3600` |

Run `npm run dev` to restart the server automatically during editing. The health endpoint is `GET /api/health`.

## Deploy on Vercel

Import this repository and select the Express preset and Node.js 24. The configured build copies the Chart.js browser bundle into `public/`. The exported Express entry point opens its MongoDB connection lazily and writes server errors to the platform log.

Set these variables in the Vercel project's Production environment.

| Variable | Value |
| --- | --- |
| `MONGODB_URI` | The hosted MongoDB driver URI, with the application's database name |
| `JWT_SECRET` | A random private signing secret of at least 32 bytes |

The database user needs read and write permissions on the application database, including index creation. Deploy after setting the variables, then check `/api/health` for a connected database and smoke-test sign-in and expense creation.

## The three project rules

| Rule | Implementation |
| --- | --- |
| Access Rule | Verify the JWT and use its subject for ownership. Categories, budgets, expenses, dashboard totals and CSV exports are scoped to that owner. A direct lookup of someone else's record returns `404`. |
| Data Rule | MongoDB uniquely indexes `user + category + month`. The server waits for indexes before listening. Duplicate inserts return `409`, including concurrent attempts. |
| Limit Rule | Sum expenses for the owner, category and budget month in integer paise. An alert appears when spending is strictly greater than the limit. Later reads reflect edits, deletions and changes to the budget limit. |

Dates are calendar strings in `YYYY-MM-DD` format. Budget months use `YYYY-MM`, and the default month and day follow Asia/Kolkata. Money is stored as integer paise and displayed in rupees. A category is archived when deleted, which keeps it readable on historical records. Deleting budgets and expenses removes those records. Removing a budget leaves related expenses intact.

## Architecture

![Client-server-database architecture](docs/diagrams/architecture.png)

| Path | Purpose |
| --- | --- |
| `server.js`, `app.js`, `create-app.js`, `config/` | Startup, Express middleware and MongoDB setup |
| `routes/`, `controllers/`, `validators/` | Endpoint, handler and input definitions |
| `middleware/`, `utils/` | JWT checks, response errors, async logs and dates |
| `models/`, `services/` | Mongoose schemas, owner queries, spending aggregation and CSV stream |
| `public/` | Responsive frontend and chart rendering |
| `tests/`, `postman/`, `scripts/` | Integration, UI and collection checks |
| `docs/` | Evidence, sample outputs, and editable and rendered diagrams |

MongoDB holds users, categories, budgets and expenses. Budgets and expenses reference both their owner and category. See the [database design](docs/DATABASE.md) and [API documentation](API_DOCUMENTATION.md) for field and route details.

## Run the tests

```sh
npm test
npm run test:postman
npx playwright install chromium
npm run test:browser
npm run demo:sqlite
```

The integration, Newman and browser runners start a temporary MongoDB by default and delete their generated test database. The first run may download a MongoDB binary. For an existing disposable development MongoDB server, set `TEST_MONGODB_URI` to its URI. To use an installed compatible `mongod`, set `MONGOMS_SYSTEM_BINARY` to its executable path and `MONGOMS_VERSION` to its version. To use an installed Chromium, set `CHROMIUM_PATH`.

For a manual Postman run, import the [collection](postman/Personal-Budget-Tracker.postman_collection.json) and [environment](postman/Local.postman_environment.json), select the environment, and run the collection from the beginning on a development database. The collection creates synthetic users and stores generated tokens and IDs locally. Newman supplies a real expired token dynamically.

- [Test report](TEST_REPORT.md) and [captured evidence](EVIDENCE_INDEX.md)
- [Group allocations](TEAM_CONTRIBUTIONS.md), [syllabus mapping](SYLLABUS_MAPPING.md), and [viva preparation](VIVA_PREPARATION.md)

## Scope and improvements

The browser stores the Bearer token in session storage. Signing out clears it from the tab, and a copied token remains valid until it expires. The rate limiter holds counters in memory for one server process. Budget alerts appear in the app. Possible extensions include server-side session revocation, recurring expenses and email notifications. The SQLite demonstration runs separately from the MongoDB application.
