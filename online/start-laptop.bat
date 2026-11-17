@echo off
REM Scotland Yard: build once, then run the game server on this laptop for phones on the same Wi-Fi.
cd /d "%~dp0"
if not exist node_modules ( echo Installing dependencies... && call npm install )
REM Always rebuild so the game you open is the latest version of the code (takes a few seconds).
echo Building the latest version...
call npm run build
if errorlevel 1 ( echo Build failed. Fix the error above, then run this again. && pause && exit /b 1 )
set PORT=3001
echo.
echo Starting Scotland Yard on port %PORT%. Keep this window open while you play.
echo Open http://localhost:%PORT%/host on this laptop; phones scan the QR code on screen.
echo.
start "" http://localhost:%PORT%/host
call npm start
