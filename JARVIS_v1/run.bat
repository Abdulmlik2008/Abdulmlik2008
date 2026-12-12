@echo off
rem Double-click to start JARVIS.
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
    echo JARVIS is not installed yet. Run install.bat first.
    pause
    exit /b 1
)
".venv\Scripts\python.exe" main.py
if errorlevel 1 (
    echo.
    echo JARVIS stopped with an error. Run doctor.bat or send the log to Claude.
    pause
)
