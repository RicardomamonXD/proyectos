@echo off
chcp 65001 >nul
net session >nul 2>&1 || (
  echo Haz clic derecho sobre este archivo y elige "Ejecutar como administrador".
  pause
  exit /b 1
)
netsh advfirewall firewall delete rule name="Restaurante (puerto 8000)" >nul 2>&1
netsh advfirewall firewall add rule name="Restaurante (puerto 8000)" dir=in action=allow protocol=TCP localport=8000 profile=private
echo.
echo Listo: los celulares del wifi pueden entrar al puerto 8000.
echo Verifica que el wifi del local este marcado como "Red privada" en Windows.
pause
