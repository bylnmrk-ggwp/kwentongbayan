@echo off
rem Starts the Kwentong Bayan worker. install-startup.ps1 runs this at every logon.
cd /d "%~dp0"
node --env-file=.env index.mjs
