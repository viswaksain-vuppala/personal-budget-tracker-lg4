# Viva preparation

Use the demo to explain one complete request. Start a fresh account, add a Food category, set a ₹100 monthly budget and record a ₹100 expense. Add one more paise to show the alert, then delete the added expense to show it clear. Use a second user and the first budget's ID to demonstrate HTTP 404. Try creating the first monthly budget again to demonstrate HTTP 409.

| Question | Answer |
| --- | --- |
| Which file starts the application? | `server.js` loads configuration, connects to MongoDB and creates indexes, then listens for HTTP requests with the Express app built by `app.js`. |
| What is Mongoose's job? | It provides schemas, models and query methods over the MongoDB driver's connection. Models define fields and indexes in `models/index.js`. |
| How does a password reach storage? | Registration validates inputs and hashes the password with bcrypt at cost 12. The account stores the hash, which the app selects only when needed for login. |
| What happens when someone signs in? | The login handler finds the normalized email and compares the submitted password with the hash. It then issues an expiring signed token with the user's ID as the subject. |
| What does the middleware verify? | It checks the Bearer format, signature, expected algorithm, issuer, audience and expiration, then checks that the account still exists. |
| How are authentication and authorization used? | Authentication establishes the user identity. Ownership checks use that identity to scope subsequent read, update, delete and reporting queries. |
| Why use a compound unique index? | MongoDB can reject simultaneous writes to the same owner, category and month key. The API translates a duplicate key into HTTP 409. |
| Why store paise as integers? | Rupee decimals can introduce small rounding errors in binary floating-point arithmetic. Integer paise give exact additions and exact threshold checks for the supported amounts. |
| What happens at the budget limit? | An alert is enabled only when the sum is strictly greater than the limit. Equality gives zero remaining and no alert. |
| Why is a category archived? | Historical expenses and budgets still need their category and label. Archive removes the category from active lists and prevents ordinary new assignments to it. |
| Why don't edits leave stale alerts? | Budget and dashboard reads calculate the alert from expenses in MongoDB each time. |
| How does CSV export work? | A MongoDB cursor reads the matching records, an async generator formats CSV rows, and a Node stream pipeline writes them to the HTTP response. |
| What happens when the API throws an unexpected error? | The client receives a generic 500 and a request ID. The server asynchronously logs the request ID, method, route pattern, timestamp and error type. |
| How did you verify the rules? | `tests/api.test.js` uses real MongoDB. Newman runs the Postman collection, and the Chromium check uses the real Express app to exercise the browser features. |
| What is the SQLite script for? | It demonstrates the syllabus's relational concepts in a separate in-memory process. The main application uses MongoDB. |
