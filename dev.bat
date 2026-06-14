@echo off
REM NexaMind Local Dev Bootstrap for Windows
REM Usage: dev.bat [--reset]

echo.
echo  Starting NexaMind development stack...
echo.

REM Start infrastructure
echo [1/4] Starting PostgreSQL + Redis via Docker...
docker compose -f infra\docker\docker-compose.yml up -d postgres redis
if %ERRORLEVEL% NEQ 0 (
  echo ERROR: Docker failed. Make sure Docker Desktop is running.
  exit /b 1
)

REM Wait for postgres
echo [2/4] Waiting for PostgreSQL...
:wait_loop
docker compose -f infra\docker\docker-compose.yml exec -T postgres pg_isready -U nexamind -q >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
  timeout /t 2 /nobreak >nul
  goto wait_loop
)
echo      PostgreSQL ready

REM Seed database
echo [3/4] Seeding database...
cd apps\api-gateway
call npx tsx src/db/seed.ts 2>nul
cd ..\..

REM Start all services
echo [4/4] Starting API gateway + dashboard...
echo.
echo  Dashboard: http://localhost:3001
echo  API:       http://localhost:4000
echo  Login:     demo@nexamind.io / demo
echo.

npm run dev
