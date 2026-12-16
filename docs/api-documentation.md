# API

All paths start with /api. Requests and responses use JSON except the 204 logout response. Protected operations require Authorization with a Bearer token returned by sign-in.

| Method and path | Behavior |
| --- | --- |
| GET /health | API process status only |
| POST /session | Accept email and password, return token and email |
| DELETE /session | Invalidate current session |
| GET /users | Admin only. List email addresses and roles |
| POST /users | Admin only. Create an assessor with email and password |
| GET /workspace | Return revision and records |
| PUT /workspace | Validate revision and records, commit changes and return updated snapshot |
| POST /reports | Accept assessmentId and revision, log request and return audit event without changing revision |
| GET /ai-status | Signed-in provider and runtime status |
| POST /analysis | Accept cwe, severity and mode (explanation or aiDraft), or mode summary with counts in order Critical, High, Medium, Low, Informational. Return draft |

Errors carry an error string. Handle validation errors (400), missing sessions (401), disallowed roles (403), missing assessments (404), stale revisions (409), oversized bodies (413), excessive login attempts (429) and unavailable dependencies (503). The JSON request limit is 16 MB.
