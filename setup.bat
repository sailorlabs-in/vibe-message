@echo off
echo ================================
echo Vibe Message - NX Workspace Setup
echo ================================
echo.

echo [1/4] Checking if .env exists...
if not exist ".env" (
    if exist ".env.example" (
        copy ".env.example" ".env" >nul
        echo Created .env from .env.example - review DATABASE_URL, REDIS_* and VAPID keys
    ) else (
        echo ERROR: .env not found at the repository root!
        echo Create it with DATABASE_URL, JWT_SECRET, SUPER_ADMIN_* and REDIS_* values.
        exit /b 1
    )
)
echo ✓ .env found (shared by the gateway and the worker service)

echo.
echo [2/4] Creating frontend .env...
if not exist "apps\frontend\.env" (
    echo VITE_API_URL=http://localhost:3200/api> apps\frontend\.env
    echo ✓ apps\frontend\.env created
) else (
    echo ✓ apps\frontend\.env already exists
)

echo.
echo [3/4] Installing Workspace Dependencies...
call npm install
if errorlevel 1 (
    echo ERROR: Failed to install workspace dependencies
    exit /b 1
)
echo ✓ Workspace dependencies installed

echo.
echo [4/4] Building libraries and backend apps...
call npx nx run-many -t build --projects=@vibe-message/gateway,@vibe-message/worker-service
if errorlevel 1 (
    echo ERROR: Build failed
    exit /b 1
)
echo ✓ Build complete
echo   The database schema is created by the TypeORM migrations, which run
echo   automatically when the gateway / worker service starts.
echo   Make sure PostgreSQL and Redis are running and the database exists.

echo.
echo ================================
echo ✓ Setup Complete!
echo ================================
echo.
echo Next steps:
echo Run all apps simultaneously: npm run serve-all
echo   Gateway: http://localhost:3200/api  (Swagger: /docs)
echo   Worker:  http://localhost:3201/health
echo   Admin console: http://localhost:3001
echo.
echo Super Admin Login: the SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD from .env
echo.
