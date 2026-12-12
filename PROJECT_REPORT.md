# Project completion report

**Learning Group 04 · Brief 69 · Personal Budget Tracker**

## Delivered

- Express REST API and MongoDB persistence
- User registration, JWT login, user profiles and scoped record access
- Category, budget and expense management with a responsive INR dashboard
- Database-enforced monthly budget uniqueness and live spending alerts
- CSV export, query validation, rate limiting and redacted error logging
- Postman collection and environment, test scripts and run transcripts
- Application and API evidence, reusable diagrams, database notes, group allocations, syllabus mapping and viva preparation

## Verified

The normal server entry point connected to local MongoDB and served the API and frontend. The Node suite reported 18 passing tests. Newman ran 48 requests and passed 92 assertions. The Chromium workflow exercised the live app and generated screenshots using synthetic records. The separate SQLite demonstration also ran successfully.

## Environment and scope

Testing covered local MongoDB and Chromium. Atlas connectivity and the Postman desktop GUI remain unverified. The access model is owner-based, and alerts appear in the app. Category archiving preserves references in historical records. The browser clears an expiring JWT on sign-out. See the [test report](TEST_REPORT.md) and [evidence index](EVIDENCE_INDEX.md) for the recorded details and screenshots.
