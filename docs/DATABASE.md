# MongoDB schema

![MongoDB collection relationships](diagrams/database.png)

All four collections use MongoDB ObjectIds and Mongoose timestamps `createdAt` and `updatedAt`.

| Collection | Fields | Indexes besides `_id` |
| --- | --- | --- |
| `users` | `name`, normalized `email`, bcrypt `passwordHash` | Unique `{email:1}` |
| `categories` | `user`, `name`, `description`, `archivedAt` | `{user:1,archivedAt:1,name:1}` |
| `budgets` | `user`, `category`, `month`, `limitPaise` | Unique `{user:1,category:1,month:1}`, plus `{user:1,month:1}` |
| `expenses` | `user`, `category`, `amountPaise`, `description`, `date` | `{user:1,date:-1}`, `{user:1,category:1,date:-1}` |

Mongoose reference fields store IDs. The application checks that new expense and budget category references belong to the signed-in user. Category archiving removes the record from active selection and preserves references made before the archive. A concurrent write that already validated the category may finish after archiving and keeps a valid historical reference. Budgets and expenses can be edited independently of one another.

Expense dates are validated calendar strings, so a monthly query has inclusive lexical bounds such as `2026-01-01` through `2026-01-31`. MongoDB groups matching expenses by category and month and sums integer paise. The response calculates utilization and the exact threshold from the sum. No stored totals need synchronization after expense edits.

The startup code creates the existing indexes and waits for completion. If old data contains duplicates that violate a unique index, startup fails until those records are reconciled.
