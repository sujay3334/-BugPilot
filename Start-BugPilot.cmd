@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1 || goto missing
where npm.cmd >nul 2>&1 || goto missing
node -e "const [major,minor]=process.versions.node.split('.').map(Number);process.exit(major>22||(major===22&&minor>=14)?0:1)" || goto missing
if not exist .env copy .env.example .env >nul
if not exist .git (
 where git >nul 2>&1 && git init -b main
)
if not exist node_modules\.bin\vite.cmd (
 call npm.cmd ci || goto fail
)
call npm.cmd test || goto fail
echo Open http://127.0.0.1:5173 when Vite is ready.
call npm.cmd run dev
if errorlevel 1 goto fail
exit /b 0
:missing
echo Install Node.js 24 with npm and reopen this launcher.
:fail
echo Setup stopped. Review the message above.
pause
exit /b 1
