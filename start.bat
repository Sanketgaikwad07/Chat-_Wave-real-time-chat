@echo off
echo ========================================
echo    ChatWave - Starting Application
echo ========================================
echo.

REM Start backend server
echo [1/2] Starting backend server on port 3001...
start "ChatWave Backend" cmd /k "cd /d %~dp0server && node index.js"
timeout /t 2 /nobreak > nul

REM Start frontend dev server
echo [2/2] Starting frontend on port 5174...
start "ChatWave Frontend" cmd /k "cd /d %~dp0 && npm run dev"
timeout /t 3 /nobreak > nul

echo.
echo ========================================
echo  ChatWave is starting!
echo  Backend:  http://localhost:3001
echo  Frontend: http://localhost:5174
echo ========================================
echo.
echo Both server windows should open. Close them to stop.
pause
