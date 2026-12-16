# Local database setup

The backend uses Prisma with the MySQL service in `docker-compose.yml`. The
initial schema is recorded in `backend/prisma/migrations`; new migrations
should be committed alongside schema changes.

## Windows local mode

Start-Shield.cmd local uses an isolated database under .shield-local/workspace. Keep this entire folder private and outside source control. Back it up with the server stopped. The database is independent of the Docker volume. Test fixtures use a separate instance on port 33318. Local mode requires the MySQL binaries and Node.js but no Docker service.

## Docker first-time setup

From the repository root, copy the example environment files:

```powershell
Copy-Item .env.example .env
Copy-Item backend\.env.example backend\.env
```

Set `MYSQL_ROOT_PASSWORD` and `MYSQL_PASSWORD` in the root `.env`. Set the
same app password in both database URLs in `backend\.env`. URL-encode any
reserved characters in the URL password.

Start MySQL:

```powershell
docker compose up -d
```

On first initialization, MySQL creates the dedicated Prisma shadow database
and grants `shield_user` access to it through
`docker/mysql/init/01-shadow-database.sql`. This keeps Prisma's development
migrations from needing global database privileges.

Install backend dependencies and apply committed migrations:

```powershell
Set-Location backend
npm ci
npm run db:migrate
```

`db:migrate` is for development and may prompt to create a migration if the
Prisma schema has changed. Commit any generated migration directory. Use
`npm run db:deploy` to apply committed migrations in a deployment environment.

## Existing MySQL volume

MySQL only runs files in `/docker-entrypoint-initdb.d` when initializing an
empty data directory. If the Compose volume already exists, connect to MySQL
as root and run the statements from `docker/mysql/init/01-shadow-database.sql`
once. This preserves existing database data; do not remove the Compose volume
unless you intentionally want to delete that data.

## Shared workspace and AI drafts

With MySQL running, apply the migrations and generate the client from the
backend directory using `npm.cmd run db:deploy` and `npm.cmd run db:generate`.

Create an assessor from the backend directory. Supply the email and a password
of at least 12 characters in the process environment. The command only creates
new accounts and stores the password as a salted hash.

````powershell
$env:SHIELD_ASSESSOR_EMAIL = Read-Host "Assessor email"
$env:SHIELD_ASSESSOR_PASSWORD = Read-Host "Assessor password" -MaskInput
try {
  .\node_modules\.bin\tsx.cmd src/createAssessor.ts
} finally {
  Remove-Item Env:SHIELD_ASSESSOR_PASSWORD, Env:SHIELD_ASSESSOR_EMAIL
}
````

Start the API and frontend with their existing development commands. In **Settings**, choose **Sign in to share records** and optionally **Import browser
records**. Import adds browser records with new IDs to the shared workspace.
New shared assessments require a target with a currently valid authorization
reference. Shared saves reject changes made against an outdated workspace
revision. Use **Reload shared records** to load the latest revision.

Use [local AI setup](local-ai.md) to load the Jarvis Qwen model. Set `SHIELD_OLLAMA_MODEL` only to select an existing Ollama installation.
Finding drafts use only the selected CWE identifier and recorded severity. Executive summaries use aggregate severity counts. The reviewer can enter the final remediation separately. Optional
`FRONTEND_ORIGIN` and Vite's `VITE_API_URL` can override the local development
addresses. The default API bind address is loopback.
