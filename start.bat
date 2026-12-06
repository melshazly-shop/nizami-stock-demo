@echo off
chcp 65001 >nul
title نظامي ستوك
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js مش متسطب على الجهاز - نزله من nodejs.org واختار LTS وبعدين شغل الملف ده تاني & pause & exit /b)
start "" cmd /c "timeout /t 4 >nul & start "" http://localhost:3100"
echo نظامي ستوك شغال. سيب الشاشة دي مفتوحة، ولو قفلتها النظام هيقف.
node server.js
pause
