@echo off
chcp 65001 >nul
cd /d "%~dp0"
set PY=python
where python >nul 2>nul || set PY=py -3
if not exist .venv\Scripts\python.exe (
  echo Creando el entorno por primera vez. Necesita internet solo esta vez...
  %PY% -m venv .venv || goto sinpython
)
fc /b requirements.txt .venv\requisitos.txt >nul 2>nul || (
  echo Instalando o actualizando lo necesario...
  .venv\Scripts\python -m pip install -q -r requirements.txt && copy /y requirements.txt .venv\requisitos.txt >nul
)
.venv\Scripts\python -m app.arranque
pause
goto :eof
:sinpython
echo.
echo No se encontro Python. Instala Python 3.11 o superior desde python.org
echo y marca la casilla "Add python.exe to PATH". Luego vuelve a abrir este archivo.
pause
