# REST API

The base path is `/api`. Send JSON write requests with `Content-Type: application/json`. Protected requests require `Authorization: Bearer <token>`. The browser signs out by clearing its session token.

## Routes

| Method and path | Auth | Success | Details |
| --- | --- | --- | --- |
| `GET /health` | Public | 200 | Reports application and database readiness. Returns 503 if MongoDB is disconnected. |
| `POST /auth/register` | Public | 201 | Body `{name,email,password}`. Returns a safe profile. |
| `POST /auth/login` | Public | 200 | Body `{email,password}`. Returns `{user,token,expiresIn}`. |
| `GET /users/profile` | Bearer | 200 | Current account. |
| `PATCH /users/profile` | Bearer | 200 | Set `name`, `email`, or both. |
| `GET /categories` | Bearer | 200 | Lists active categories. Accepts `search` and `sort`. |
| `POST /categories` | Bearer | 201 | Body `{name,description?}`. |
| `GET /categories/:id` | Bearer | 200 | One active, owned category. |
| `PATCH /categories/:id` | Bearer | 200 | Update `name` or `description`. |
| `DELETE /categories/:id` | Bearer | 204 | Archive an active category. |
| `GET /budgets` | Bearer | 200 | List budgets. Accepts `month` and `category`. |
| `POST /budgets` | Bearer | 201 | Body `{category,month,limitPaise}`. |
| `GET /budgets/:id` | Bearer | 200 | Budget and current spending. |
| `PATCH /budgets/:id` | Bearer | 200 | Set `limitPaise`. |
| `DELETE /budgets/:id` | Bearer | 204 | Delete a budget. Expense history remains. |
| `GET /expenses` | Bearer | 200 | List expenses with date, month, category, search and sort filters. |
| `GET /expenses/export` | Bearer | 200 | Stream matching CSV rows with `amount_inr` formatted to two decimals. |
| `POST /expenses` | Bearer | 201 | Body `{category,amountPaise,description,date}`. |
| `GET /expenses/:id` | Bearer | 200 | One owned expense. |
| `PATCH /expenses/:id` | Bearer | 200 | Set one or more expense fields. |
| `DELETE /expenses/:id` | Bearer | 204 | Delete an expense. |
| `GET /dashboard` | Bearer | 200 | Monthly amounts, category count, exceeded count, budget details, spending by category and five recent expenses. Accepts `month`. |

## Validation and filters

- Object IDs contain 24 hexadecimal characters. Month and date formats are `YYYY-MM` and `YYYY-MM-DD`.
- Amounts and limits are integers from 1 to 100,000,000,000 paise. Category names allow up to 60 characters and descriptions up to 240.
- Register with a valid email, a name of 2–80 characters and a password of at least eight characters and at most 72 UTF-8 bytes.
- Lists use `page=1` and `limit=20` by default. The maximum page size is 100. Category sorts are `name`, `-name` and `-createdAt`. Expense sorts are `date`, `-date`, `amountPaise` and `-amountPaise`.
- Expense filters are `month`, `category`, `from`, `to`, `search` and `sort`. Dates are inclusive. Supplying both a month and explicit dates intersects their ranges. Exports take the same filters and stream the full result set.
- Searches match a literal case-insensitive substring. Ownership comes from the verified token and is unavailable as an input field.

## Response format

Single-record responses use `{"data":{...}}`. Lists add `"meta":{"page":1,"limit":20,"total":1}`. A successful `204` has no body. Budget responses include `spentPaise`, `remainingPaise`, `utilizationPercent` and `exceeded`. Category labels on related history remain visible after archiving. Dashboard remaining is the sum of all budget limits minus all monthly expenses, including spending in categories without budgets.

Errors have the form `{"error":{"code":"NOT_FOUND","message":"Budget was not found."}}`. Validation errors add an array of field and message pairs.

| Status | When it applies |
| --- | --- |
| 400 | Invalid input, ID or JSON |
| 401 | Missing, invalid or expired JWT, or incorrect credentials |
| 404 | Record missing or outside ownership scope |
| 409 | Duplicate email or monthly budget |
| 413 | JSON payload above 16 KB |
| 429 | Too many authentication attempts |
| 500 | Unexpected failure with a sanitized response and a server request ID |

Import the [Postman collection](postman/Personal-Budget-Tracker.postman_collection.json) and its [environment](postman/Local.postman_environment.json) for complete example requests.
