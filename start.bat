@echo off
title Scotland Yard - starting
REM Double-click this to play. The laptop is the local server; phones join over
REM the same Wi-Fi/hotspot by scanning the LAN QR code shown on the host screen.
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
REM Phone hotspots are usually treated as "Public" networks, where Windows blocks
REM incoming connections. Add one firewall rule for the game port (asks for admin once).
netsh advfirewall firewall show rule name="Scotland Yard %PORT%" >nul 2>&1
if errorlevel 1 (
  echo Allowing phones through Windows Firewall on port %PORT%. Press Yes on the Windows prompt.
  powershell -NoProfile -Command "Start-Process netsh -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList 'advfirewall firewall add rule name=\"Scotland Yard %PORT%\" dir=in action=allow protocol=TCP localport=%PORT% profile=any'" 2>nul
  netsh advfirewall firewall show rule name="Scotland Yard %PORT%" >nul 2>&1
  if errorlevel 1 ( echo Firewall rule not added. If phones cannot connect, run this file again and press Yes. ) else ( echo Firewall rule added. )
)
echo.
echo ============================================================
echo  Scotland Yard is starting on port %PORT%.
echo  Keep this window open while you play. Close it to stop.
echo  Home screen:  http://localhost:%PORT%/
echo  Phones:       scan the QR code on the host screen (same Wi-Fi)
echo  The server will print the phone/LAN address after it starts.
echo  If a hotspot has multiple adapters, set LAN_IP to the laptop address.
echo ============================================================
echo.
start "" http://localhost:%PORT%/
title Scotland Yard - running
call npm start
echo.
echo The server stopped. Press any key to close.
pause >nul
