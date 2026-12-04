@echo off
rem Bot runs, long: four seeds, four game hours each, about 2 1/2 hours. Ctrl+C or closing the window stops it safely.
cd /d "%~dp0"
call npm run botruns -- long
pause
