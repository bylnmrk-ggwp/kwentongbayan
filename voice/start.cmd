@echo off
rem Starts the Kwentong Bayan Tagalog voice. install-startup.ps1 runs this at every logon.
cd /d "%~dp0"
set PYTHONUNBUFFERED=1
set PYTHONIOENCODING=utf-8
".venv\Scripts\python.exe" tagalog_voice_server.py >> voice.log 2>&1
