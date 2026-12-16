@echo off
setlocal
title Iniciar VenoyBot - PM2
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
    echo [ERRO] Instale o Node.js executando install.ps1.
    exit /b 1
)
where pm2.cmd >nul 2>&1
if errorlevel 1 (
    echo [ERRO] PM2 nao encontrado. Execute install.ps1.
    exit /b 1
)
if not exist "node_modules\" (
    echo [ERRO] Dependencias ausentes. Execute install.ps1.
    exit /b 1
)
call pm2.cmd describe venoy-bot >nul 2>&1
if errorlevel 1 (
    call pm2.cmd start "src/index.js" --name venoy-bot --cwd "%CD%" --time
) else (
    call pm2.cmd restart venoy-bot --update-env
)
if errorlevel 1 exit /b 1
call pm2.cmd save
if errorlevel 1 exit /b 1
echo [OK] VenoyBot iniciado. Use comandos-venoyBot.bat para gerenciar.
exit /b 0
