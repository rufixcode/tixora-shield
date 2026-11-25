# Local database setup

The backend uses Prisma with the MySQL service in `docker-compose.yml`. The
initial schema is recorded in `backend/prisma/migrations`; new migrations
should be committed alongside schema changes.

## First-time setup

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
