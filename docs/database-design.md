# Data model

User stores unique emails, salted password hashes and roles. Session links a token digest and expiry to a User. Workspace row 1 tracks the shared revision. Target has many Assessments. Assessment has many Observations and Findings. Foreign keys enforce parent relationships. JSON record fields hold the validated form data including approval snapshots and optional risk ratings. AuditEvent records date, actor, action and record ID. The workspace returns the most recent 10,000 audit events.

Shared updates compare revisions and write changed records and audit events in one transaction. Shared record removal is disallowed. Report requests use a separate transaction. Retain the MySQL volume and back up the database before migrations. Browser records are separate and do not have a server backup.

```mermaid
erDiagram
    User ||--o{ Session : owns
    Target ||--o{ Assessment : covers
    Assessment ||--o{ Finding : contains
    Assessment ||--o{ Observation : records
```

Workspace and AuditEvent are independent tables. Audit record IDs may refer to different entity types. Audit actor names are captured when the event occurs.
