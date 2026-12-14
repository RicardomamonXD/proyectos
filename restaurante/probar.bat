@echo off
cd /d "%~dp0"
if not exist .venv python -m venv .venv
.venv\Scripts\python -m pip install -q -r requirements-dev.txt
.venv\Scripts\python -m pytest -q
pause
