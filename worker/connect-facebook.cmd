@echo off
rem Connects the Facebook page for the nightly report: see connect-facebook.mjs.
cd /d "%~dp0"
node connect-facebook.mjs
echo.
pause
