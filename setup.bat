@echo off
:: ── ENER·F2 Intelligence Dashboard — One-Command Setup (Windows) ─────────────
:: Usage: Double-click this file, or run it in Command Prompt

setlocal enabledelayedexpansion
cls

echo.
echo   ================================================================
echo      ENER.F2 Intelligence Dashboard - Setup Script
echo   ================================================================
echo.

:: ── 1. Check Node.js ─────────────────────────────────────────────────────────
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo   Node.js is not installed.
    echo.
    echo   Please do the following:
    echo    1. Open your browser and go to: https://nodejs.org
    echo    2. Click the big green LTS download button
    echo    3. Run the installer  ^(accept all defaults^)
    echo    4. Close and reopen this Command Prompt
    echo    5. Run this script again by double-clicking setup.bat
    echo.
    pause
    exit /b 1
)

:: Check Node.js version
for /f "tokens=*" %%v in ('node -e "console.log(parseInt(process.version.slice(1)))"') do set NODE_MAJOR=%%v
if !NODE_MAJOR! LSS 18 (
    echo   Node.js 18 or higher is required.
    for /f "tokens=*" %%v in ('node --version') do echo   You currently have: %%v
    echo   Please update at: https://nodejs.org
    echo.
    pause
    exit /b 1
)

for /f "tokens=*" %%v in ('node --version') do echo   Node.js %%v detected
echo.

:: ── 2. Install npm dependencies ──────────────────────────────────────────────
echo   Installing dependencies (this may take a minute)...
call npm install --loglevel=error
if %errorlevel% neq 0 (
    echo.
    echo   Failed to install dependencies.
    echo   Check your internet connection and try again.
    echo.
    pause
    exit /b 1
)
echo   Dependencies installed
echo.

:: ── 3. Run the cross-platform Node.js setup script ───────────────────────────
node "%~dp0scripts\setup-interactive.js"
set EXIT_CODE=%errorlevel%

echo.
if %EXIT_CODE% equ 0 (
    echo   Setup complete!
) else (
    echo   Setup encountered an error. See message above.
)

pause
exit /b %EXIT_CODE%
