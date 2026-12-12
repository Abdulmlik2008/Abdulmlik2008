@echo off
rem Double-click to check that everything JARVIS needs is working.
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
    echo JARVIS is not installed yet. Run install.bat first.
    pause
    exit /b 1
)
".venv\Scripts\python.exe" -m jarvis.doctor
echo.
pause
