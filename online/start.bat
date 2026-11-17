@echo off
title Scotland Yard - starting
REM Double-click this to play. It builds the latest version of the game, starts the server on this laptop
REM and opens the host screen. Phones on the same Wi-Fi join by scanning the QR code on the TV.
cd /d "%~dp0"
if not exist node_modules (
  echo Installing the game for the first time. This takes a minute...
  call npm install
  if errorlevel 1 ( echo Install failed. Make sure Node.js is installed from nodejs.org, then run this again. & pause & exit /b 1 )
)
echo Building the latest version of the game...
call npm run build
if errorlevel 1 ( echo Build failed. Fix the error above, then run this again. & pause & exit /b 1 )
set PORT=3001
echo.
echo ============================================================
echo  Scotland Yard is starting on port %PORT%.
echo  Keep this window open while you play. Close it to stop.
echo  Host screen:  http://localhost:%PORT%/host
echo  Phones:       scan the QR code on the TV (same Wi-Fi)
echo ============================================================
echo.
start "" http://localhost:%PORT%/
title Scotland Yard - running
call npm start
echo.
echo The server stopped. Press any key to close.
pause >nul
