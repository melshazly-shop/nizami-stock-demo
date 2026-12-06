@echo off
chcp 65001 >nul
title باك أب نظامي ستوك
cd /d "%~dp0"
set "SRC=%~dp0data"
set "DST=%USERPROFILE%\Google Drive\nizami-backup"
if not exist "%USERPROFILE%\Google Drive" set "DST=%~dp0backup"
if not exist "%SRC%\nizami.db" (echo مفيش قاعدة بيانات في مجلد data - شغل النظام الأول & pause & exit /b)
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set "STAMP=%%i"
robocopy "%SRC%" "%DST%\%STAMP%" /E /NFL /NDL /NJH /NJS /R:1 /W:1 >nul
if errorlevel 8 (echo النسخ فشل - اتأكد إن المسار متاح: %DST% & pause & exit /b)
echo تم الباك أب في: %DST%\%STAMP%
pause
