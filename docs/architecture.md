# Architecture

React renders the dashboard, inventory, assessment, evidence, review, reporting and audit screens. Vite produces a server build and a standalone copy. The standalone copy uses browser storage. Express serves the server build and the JSON API from one origin. Development mode uses the Vite origin configured in the database guide.

Signing in switches the browser client to a shared snapshot. Express checks the session and user role, validates each update with Zod and applies it through Prisma. MySQL stores the shared records. Concurrent shared edits use one revision. On conflict, preserve unsaved notes before reloading and reapplying the change.

The local model receives a CWE and severity for finding drafts or five aggregate counts for an executive summary, plus fixed task instructions. The application does not transmit attachments or raw evidence to the model. Generated drafts are separate from final notes.

MySQL stores SHA-256 digests of random session tokens for up to eight hours. Logout revokes the token. Refreshing the client loses its in-memory token. This setup is for local use with one API process.

## System components

```mermaid
flowchart TD
    User[Assessor or administrator] --> UI[React workspace]
    UI --> Browser[Browser storage]
    UI --> Demo[Temporary demo data]
    UI --> API[Express API]
    API --> Auth[Session and role checks]
    Auth --> DB[Prisma and MySQL]
    Auth --> AI[Qwen via llama.cpp or Ollama]
    UI --> Export[PDF, HTML and JSON]
```

## Review process

```mermaid
flowchart TD
    Target[Save URL] --> Scope[Record current approval]
    Scope --> Assessment[Create assessment]
    Assessment --> Import[Import report or enter evidence]
    Import --> Review[Human review]
    Review --> Decision{Verdict}
    Decision --> Confirm[Confirmed]
    Decision --> Reject[Rejected]
    Decision --> More[Needs investigation]
    More --> Review
    Confirm --> Fix[Remediation and retest]
    Confirm --> Report[Report]
    Fix --> Report
```
