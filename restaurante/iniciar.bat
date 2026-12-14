@echo off
cd /d "%~dp0"
if not exist .venv (
  echo Creando entorno por primera vez...
  python -m venv .venv
  .venv\Scripts\python -m pip install -r requirements.txt
)
echo Restaurante en http://localhost:8000  (desde otro equipo del wifi: http://IP-DE-ESTE-PC:8000)
.venv\Scripts\python -m uvicorn app.servidor:app --host 0.0.0.0 --port 8000
