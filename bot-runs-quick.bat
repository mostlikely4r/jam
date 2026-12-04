@echo off
rem Bot runs, quick: four seeds, one game hour each, about 35 minutes. Ctrl+C or closing the window stops it safely.
cd /d "%~dp0"
call npm run botruns -- quick
pause
