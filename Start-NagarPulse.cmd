@echo off
setlocal
cd /d "%~dp0"
title NagarPulse - Local demo
if exist ".venv\Scripts\python.exe" goto install
where py >nul 2>&1
if errorlevel 1 goto systempython
py -3 -m venv .venv
if errorlevel 1 goto systempython
goto install
:systempython
python -m venv .venv
if errorlevel 1 goto missing
:install
if exist ".venv\ready-v2" goto launch
echo Installing the packages for first use. Internet access is needed once.
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -r requirements.txt
if errorlevel 1 goto failed
type nul > ".venv\ready-v2"
:launch
".venv\Scripts\python.exe" start.py
if errorlevel 1 goto failed
exit /b 0
:missing
echo Install Python 3.11 or newer and make sure Python is on PATH.
goto wait
:failed
echo See the message above and the troubleshooting section in README.md.
:wait
pause
exit /b 1
