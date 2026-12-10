@echo off
rem Starts the Kwentong Bayan worker. install-startup.ps1 runs this at every logon.
rem Claude Code installs to %USERPROFILE%\.local\bin, which is not on the logon PATH.
set "PATH=%USERPROFILE%\.local\bin;%PATH%"
cd /d "%~dp0"
node --env-file=.env index.mjs
