# Syllabus mapping

| Module | Demonstrated in this project | Main files |
| --- | --- | --- |
| 1 · Node.js and Express.js | Package management, HTTP server, modular routing, status codes and responses | `package.json`, `server.js`, `app.js`, `routes/api.js` |
| 2 · SQLite | Standalone in-memory demonstration with DDL, keys, constraints, parameterized CRUD and a join | `scripts/sqlite-demo.js` |
| 3 · REST and validation | JSON REST endpoints, body/parameter/query schemas, consistent errors and tests | `routes/api.js`, `validators/requests.js`, `tests/api.test.js` |
| 4 · Authentication | Bcrypt registration, JWT issue/verify, sign-in and user profile management | `controllers/auth.js`, `middleware/authenticate.js` |
| 5 · Middleware and authorization | Middleware order, protected routes, owner checks, async logging and central errors | `app.js`, `middleware/`, `services/records.js`, `utils/logger.js` |
| 6 · File handling and async operations | Promise-based logging, async database operations, byte-based validation, filesystem operations in evidence tooling | `utils/logger.js`, `validators/requests.js`, `scripts/browser-check.js` |
| 7 · Streams and data processing | Mongoose cursor, readable stream, row conversion and HTTP response piping | `services/expense-export.js` |
| 8 · MongoDB integration | Connection setup, common schema options, references and indexes | `config/db.js`, `models/index.js` |
| 9 · MongoDB CRUD and queries | CRUD, filtering, sorting, pagination, aggregation, and case-insensitive search | `controllers/`, `services/`, `postman/` |
| 10 · Secure MongoDB API integration | Ownership-aware queries, hashing, JWT, secure headers and API/client integration | `middleware/`, `public/js/app.js`, `tests/api.test.js` |

| Outcome | Project evidence |
| --- | --- |
| CO1 | Express setup, modular API, and separate relational CRUD demonstration. |
| CO2 | REST validation, status codes, bcrypt and JWT. |
| CO3 | Middleware, owner authorization, async file logging, error handling, and byte-length checks. |
| CO4 | Streamed CSV transformation and MongoDB schemas/models. |
| CO5 | Protected MongoDB CRUD, query filters, search, sorting and integration tests. |

The application uses one account type and owner-based authorization. The syllabus also covers multiple role permissions, standalone native-driver CRUD, and separate duplex stream exercises. Those concepts are outside this brief's application scope. Atlas configuration is documented, and the recorded test runs used local MongoDB.
