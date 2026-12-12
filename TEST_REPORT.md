# Test report

The application was tested on Node.js 24.24.0 against MongoDB 7.0.24. Its frontend was tested in Chromium 158 at desktop and mobile widths. Demo accounts and financial data were generated in dedicated test databases.

| Check | Outcome | Evidence |
| --- | --- | --- |
| Normal startup | MongoDB connected, indexes created, and both the HTML and health endpoints returned HTTP 200 | [Startup transcript](docs/test-results/startup.txt) |
| Node.js integration | 18 reported tests passed, 0 failed | [Integration transcript](docs/test-results/integration.txt) |
| Postman collection via Newman | 48 requests, 92 assertions, 0 failures | [Newman transcript](docs/test-results/newman.txt) |
| Chromium app workflow | Registration, category and budget creation, expense creation/editing, search, CSV, charts, mobile overflow check, profile, reload and sign-out passed | [Browser transcript](docs/test-results/browser.txt) |
| Optional SQLite demo | Table creation, parameterized insert/update/read/delete, join and zero rows after delete | [SQLite transcript](docs/test-results/sqlite.txt) |

## Project rules

- **Access Rule.** Tested two accounts and verified that a second user could not read, update, delete or use the first user's records. Checked list, dashboard and CSV isolation.
- **Data Rule.** Six simultaneous creates for the same key returned one HTTP 201 and five HTTP 409 responses, and MongoDB stored one budget. A different month was accepted.
- **Limit Rule.** Tested spending below the limit, exactly at the limit and one paise over. Raising and restoring the limit updated the flag. Removing the extra expense cleared it.

The Node suite also checked incorrect passwords, bcrypt storage, expired and invalid JWTs, unauthorized access, validation, archives, filtering, pagination, dashboard totals, CSV quoting and rate limiting. An injected controller error returned a generic 500 and produced a redacted log. The production dependency audit reported zero known vulnerabilities at execution time. Atlas and the Postman desktop GUI were outside the recorded runs.
