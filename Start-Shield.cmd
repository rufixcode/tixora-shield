@echo off
setlocal
cd /d "%~dp0"
if not exist "frontend\node_modules\.bin\vite.cmd" (
  call npm.cmd --prefix frontend ci || goto failed
)
if not exist "backend\node_modules\.bin\prisma.cmd" (
  call npm.cmd --prefix backend ci || goto failed
)
if /i "%~1"=="shared" (
  docker compose up -d --wait mysql || goto failed
  call npm.cmd --prefix backend run db:deploy || goto failed
)
node backend/check-client.cjs || call npm.cmd --prefix backend run db:generate || goto failed
call npm.cmd --prefix backend run build || goto failed
call npm.cmd --prefix frontend run build || goto failed
echo Open http://127.0.0.1:3000 unless PORT is customized.
if /i "%~1"=="local" (
  node backend/local.cjs
  if errorlevel 1 goto failed
  exit /b 0
)
if /i "%~1"=="shared" (
  node backend/bootstrap.cjs || goto failed
)
call npm.cmd --prefix backend start
exit /b %errorlevel%
:failed
echo Startup stopped. Check the first error above and docs\database-setup.md.
pause
exit /b 1
