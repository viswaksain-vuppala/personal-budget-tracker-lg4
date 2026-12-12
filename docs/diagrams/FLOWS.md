# System and request diagrams

## Client, server and database

```mermaid
flowchart LR
  Browser["Browser UI"] -->|"Fetch and Bearer JWT"| Express["Express REST API"]
  Postman["Postman or Newman"] -->|"HTTP and JSON"| Express
  Express --> Mongoose["Mongoose models"]
  Mongoose --> Mongo["MongoDB"]
  Express --> Log["Redacted error log"]
```

## Database relationships

```mermaid
erDiagram
  USERS ||--o{ CATEGORIES : owns
  USERS ||--o{ BUDGETS : owns
  USERS ||--o{ EXPENSES : owns
  CATEGORIES ||--o{ BUDGETS : groups
  CATEGORIES ||--o{ EXPENSES : groups
  USERS {
    ObjectId _id PK
    string email UK
    string name
    string passwordHash
  }
  CATEGORIES {
    ObjectId _id PK
    ObjectId user FK
    string name
    string description
    date archivedAt
  }
  BUDGETS {
    ObjectId _id PK
    ObjectId user FK
    ObjectId category FK
    string month
    int limitPaise
  }
  EXPENSES {
    ObjectId _id PK
    ObjectId user FK
    ObjectId category FK
    string date
    string description
    int amountPaise
  }
```

Budget uniqueness uses the three fields `user`, `category` and `month` together.

## Registration, login and JWT

```mermaid
flowchart TD
  Action{"Account action"}
  Action -->|"Register"| ValidateR["Validate name, email and password"]
  ValidateR --> Hash["Hash password with bcrypt"]
  Hash --> Store["Create user in MongoDB"]
  Store --> Created["Return HTTP 201 with safe profile"]
  Action -->|"Sign in"| ValidateL["Validate credentials"]
  ValidateL --> Compare["Fetch hash and compare with bcrypt"]
  Compare --> Valid{"Valid credentials?"}
  Valid -->|"Yes"| JWT["Sign expiring JWT"]
  Valid -->|"No"| Denied["Return HTTP 401"]
  JWT --> Reply["Return token and profile"]
```

## Middleware and protected requests

```mermaid
flowchart TD
  Request["HTTP request"] --> Headers["Security headers and request ID"]
  Headers --> Json["Parse JSON and limit body size"]
  Json --> Public{"Public API route?"}
  Public -->|"Yes"| PublicRoute["Health or rate-limited auth route"]
  Public -->|"No"| Auth["Verify JWT and load user"]
  Auth --> Valid{"Valid identity?"}
  Valid -->|"No"| Denied["Return HTTP 401"]
  Valid -->|"Yes"| Check["Validate body, parameters and query"]
  Check --> Handler["Call controller with authenticated user ID"]
  Handler --> Result["Return JSON, CSV or HTTP 204"]
  Handler -->|"Error"| Error["Central error handler"]
```

## Access Rule

```mermaid
flowchart TD
  JWT["Verified JWT subject"] --> Scope["Match token owner in database query"]
  Scope --> Own{"Owned record found?"}
  Own -->|"Yes"| Act["Read or update owned record"]
  Own -->|"No"| Missing["Return HTTP 404"]
  Scope -->|"List or export"| Filter["Return only matching records"]
  Scope -->|"New budget or expense"| Ref["Check that category is active and owned"]
```

## Category and budget CRUD

```mermaid
flowchart TD
  Method{"Validated request method"}
  Method -->|"GET"| Read["Find owned records"]
  Method -->|"POST"| Create["Create category or validate category and insert budget"]
  Method -->|"PATCH"| Change["Update owned category or budget limit"]
  Method -->|"DELETE"| Delete["Archive category or delete budget"]
  Read --> Reply["Return JSON or HTTP 204"]
  Create --> Reply
  Change --> Reply
  Delete --> Reply
```

## Data Rule

```mermaid
flowchart TD
  Input["Validate month, category and limit"] --> Owner["Check active owned category"]
  Owner --> Insert["Insert with owner, category and month"]
  Insert --> Unique{"Unique compound index"}
  Unique -->|"New key"| Created["Return HTTP 201"]
  Unique -->|"Duplicate key"| Conflict["Map MongoDB 11000 to HTTP 409"]
```

## Limit Rule

```mermaid
flowchart TD
  Month["Find owner's expenses in budget month"] --> Group["Sum integer paise per category"]
  Group --> Compare{"Spent greater than limit?"}
  Compare -->|"Yes"| Over["Set exceeded true"]
  Compare -->|"No"| Within["Set exceeded false"]
  Over --> Result["Return spent, remaining and utilization"]
  Within --> Result
```

## Source layout

```mermaid
flowchart TD
  Entry["server.js and app.js"] --> Api["routes and middleware"]
  Api --> Handlers["controllers and validators"]
  Handlers --> Data["services, models and config"]
  Entry --> UI["public HTML, CSS and JS"]
  Entry --> Checks["tests, Postman and scripts"]
  Checks --> Docs["docs and project guides"]
```
