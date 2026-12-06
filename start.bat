@echo off
chcp 65001 >nul
title نظامي ستوك
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Node.js مش متسطب على الجهاز.
  echo   نزله من nodejs.org واختار LTS، وبعدين شغل الملف ده تاني.
  echo.
  pause
  exit /b 1
)
start "" cmd /c "timeout /t 4 >nul & start "" http://localhost:3100"
echo.
echo   نظامي ستوك شغال. سيب الشاشة دي مفتوحة.
echo   لو قفلتها النظام هيقف.
echo.
node server.js
pause
