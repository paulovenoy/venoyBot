@echo off
setlocal
title VenoyBot - Instalador Windows 11 VPS

:: Verifica se esta rodando como Administrador; se nao, solicita elevacao via UAC
net session >nul 2>&1
if %errorlevel% neq 0 (
    echo Solicitando permissao de Administrador para instalar Node.js, FFmpeg e PM2...
    powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
    if %errorlevel% neq 0 (
        echo.
        echo [AVISO] Sem privilegios de Administrador. Continuando em modo usuario...
        goto :run
    )
    exit /b 0
)

:run
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" %*
set "EXIT_CODE=%errorlevel%"

echo.
if %EXIT_CODE% neq 0 (
    echo [ERRO] A instalacao terminou com codigo %EXIT_CODE%. Veja as mensagens acima.
) else (
    echo Pressione qualquer tecla para fechar esta janela...
)
pause >nul
exit /b %EXIT_CODE%
