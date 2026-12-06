@echo off
cd /d "%~dp0"
powershell -ExecutionPolicy Bypass -File ".\deploy-vps.ps1" %*
pause
