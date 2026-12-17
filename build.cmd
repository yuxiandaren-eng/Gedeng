@echo off
setlocal
cd /d "%~dp0" || exit /b 1
where py.exe >nul 2>&1
if errorlevel 1 goto systempython
py -3 -B -X utf8 scripts\build.py %*
exit /b %errorlevel%
:systempython
python -B -X utf8 scripts\build.py %*
exit /b %errorlevel%
