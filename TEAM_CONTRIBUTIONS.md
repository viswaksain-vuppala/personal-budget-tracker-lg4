# LG4 group allocation

These responsibilities are the course brief's assignments. The mapping identifies the code and checks each student should be able to explain. Git history records project stages, and individual implementation contributions should be documented from the group's own work.

| Role | Assigned responsibility | Source and API | Test and viva focus |
| --- | --- | --- | --- |
| 1 | Server setup, MongoDB, environment variables, user model, registration and hashing | `server.js`, `config/`, `models/index.js`, `controllers/auth.js` (`register`). `GET /api/health`, `POST /api/auth/register`. | Startup, index creation, email uniqueness, bcrypt hash verification. |
| 2 | Login and token generation | `controllers/auth.js` (`login`), `middleware/authenticate.js` (`issueToken`). `POST /api/auth/login`. | Good and bad login, subject, signature, issuer, audience and expiration. |
| 3 | Authentication middleware and Access Rule | `middleware/authenticate.js`, `services/records.js` (`ownRecord`, `activeCategory`), protected routes in `routes/api.js`. | Missing, invalid and expired tokens, ownership on CRUD, exports and dashboard, and why foreign IDs return 404. |
| 4 | Main record CRUD and Limit Rule | `controllers/categories.js`, `controllers/budgets.js`, `controllers/expenses.js`, `services/spending.js`. Category, budget, expense and dashboard routes. | CRUD, archival policy, MongoDB aggregation, equality edge case and alert reset. |
| 5 | Validation, error handling, Postman, README and Data Rule | `validators/requests.js`, `middleware/validate.js`, `middleware/errors.js`, `models/index.js`, `postman/`, `README.md`. `POST /api/budgets` is the Data Rule entry point. | Simultaneous duplicates, 400 and 409 responses, redacted 500 logs and the collection runner. |
