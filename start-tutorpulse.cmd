@echo off
rem Double-click to run TutorPulse on this computer. Close the window to stop it.
cd /d "%~dp0"
if not exist .next\BUILD_ID call npm run build
start "" http://localhost:3000
node node_modules\next\dist\bin\next start -H localhost -p 3000
pause
