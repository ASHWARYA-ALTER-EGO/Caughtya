@echo off
REM Scotland Yard: build once, then run the game server on this laptop for phones on the same Wi-Fi.
cd /d "%~dp0"
if not exist node_modules ( echo Installing dependencies... && call npm install )
if not exist client\dist ( echo Building... && call npm run build )
if not exist server\dist\index.js ( echo Building... && call npm run build )
set PORT=3001
echo.
echo Starting Scotland Yard on port %PORT%. Keep this window open while you play.
echo Open http://localhost:%PORT%/host on this laptop; phones scan the QR code on screen.
echo.
start "" http://localhost:%PORT%/host
call npm start
