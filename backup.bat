@echo off
chcp 65001 >nul
title باك أب نظامي ستوك
cd /d "%~dp0"
set "SRC=%~dp0data"
set "DST=%USERPROFILE%\Google Drive\nizami-backup"
if not exist "%USERPROFILE%\Google Drive" set "DST=%~dp0backup"
if not exist "%SRC%\nizami.db" (
  echo.
  echo   مفيش قاعدة بيانات في مجلد data. شغل النظام الأول.
  echo.
  exit /b 1
)
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set "STAMP=%%i"
robocopy "%SRC%" "%DST%\%STAMP%" /E /NFL /NDL /NJH /NJS /R:1 /W:1 >nul
if errorlevel 8 (
  echo.
  echo   النسخ فشل. اتأكد إن المسار متاح: %DST%
  echo.
  exit /b 1
)
echo.
echo   تم الباك أب في: %DST%\%STAMP%
echo.
