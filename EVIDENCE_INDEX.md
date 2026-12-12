# Evidence index

Screenshots of the frontend use synthetic records entered through the app and its API. API evidence renders real local HTTP responses and MongoDB query output. Values identifying sessions and password hashes are redacted before rendering.

| Evidence | What it shows | Endpoint or source | Assigned role |
| --- | --- | --- | --- |
| [01 Sign-in](docs/screenshots/01-sign-in.png) | Browser sign-in form | `POST /api/auth/login`, `public/index.html` | 2 |
| [02 Registration](docs/screenshots/02-registration.png) | Browser registration form | `POST /api/auth/register`, `controllers/auth.js` | 1 |
| [03 Categories](docs/screenshots/03-categories.png) | Created categories and search, edit and archive controls | `GET /api/categories`, `controllers/categories.js` | 4 |
| [04 Expenses](docs/screenshots/04-expenses.png) | Recorded expenses and filters | `GET /api/expenses`, `controllers/expenses.js` | 4 |
| [05 Budget alert](docs/screenshots/05-budget-alert.png) | One exceeded category with live totals and status | `GET /api/budgets`, `controllers/budgets.js` | 4 |
| [06 Dashboard](docs/screenshots/06-dashboard.png) | Monthly totals, charts, alert count, progress and recent expenses | `GET /api/dashboard`, `services/spending.js` | 4 |
| [07 Auth and health](docs/screenshots/07-authentication-and-health.png) | Successful registration/login, JWT redaction, protected profile, HTTP 401 and MongoDB health | `/api/health`, `/api/auth/*`, `/api/users/profile` | 1–3 |
| [08 Rules and validation](docs/screenshots/08-rules-and-validation.png) | Cross-owner denial, duplicate rejection, exceeded and cleared alerts, invalid input | `/api/budgets`, `/api/expenses`, `models/index.js` | 3–5 |
| [09 MongoDB records](docs/screenshots/09-mongodb-collections.png) | Actual collections, selected records, bcrypt verification, compound index | `config/db.js`, `models/index.js` | 1, 5 |
| [10 Newman results](docs/screenshots/10-newman-results.png) | Real Newman output with selected requests and run total | `postman/`, `scripts/run-postman.js` | 5 |
| [11 Mobile view](docs/screenshots/11-mobile-dashboard.png) | Working dashboard at 390 px wide | `public/css/styles.css`, `public/js/app.js` | 4 |
| [12 Server and files](docs/screenshots/12-startup-and-project-files.png) | Normal server entry point, live health check, and Git source listing | `server.js`, `config/db.js`, `app.js` | 1, 5 |
| [13 Public GitHub repository](docs/screenshots/13-public-github-repository.jpg) | Public visibility and the project source on the `main` branch | GitHub repository | 5 |

The [full Newman transcript](docs/test-results/newman.txt) includes requests for create, read, update and deletion or archiving of categories, budgets and expenses. The [integration transcript](docs/test-results/integration.txt) adds the concurrency and server-error runs. See [editable flows](docs/diagrams/FLOWS.md) for the request and rule diagrams.
