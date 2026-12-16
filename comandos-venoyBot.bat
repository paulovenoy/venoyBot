@echo off
setlocal
title Painel PM2 - VenoyBot
cd /d "%~dp0"
where pm2.cmd >nul 2>&1
if errorlevel 1 (
    echo [ERRO] PM2 nao encontrado. Execute install.ps1.
    pause
    exit /b 1
)
:menu
cls
echo ==========================================
echo         PAINEL PM2 - VENOYBOT
echo ==========================================
echo  1 - Ver processos / status
echo  2 - Ver ultimos logs
echo  3 - Reiniciar o bot
echo  4 - Iniciar o bot
echo  5 - Parar o bot
echo  6 - Remover o bot do PM2
echo  7 - Salvar lista de processos
echo  8 - Monitorar PM2 em tempo real
echo  9 - Sair
echo ==========================================
choice /c 123456789 /n /m "Escolha uma opcao [1-9]: "
if errorlevel 9 exit /b 0
if errorlevel 8 goto monitor
if errorlevel 7 goto save
if errorlevel 6 goto remove
if errorlevel 5 goto stop
if errorlevel 4 goto start
if errorlevel 3 goto restart
if errorlevel 2 goto logs
if errorlevel 1 goto status
:status
call pm2.cmd status
goto result
:logs
call pm2.cmd logs venoy-bot --lines 80 --nostream
goto result
:restart
call pm2.cmd restart venoy-bot --update-env
goto result
:start
call "%~dp0iniciar-venoyBot.bat"
goto result
:stop
call pm2.cmd stop venoy-bot
goto result
:remove
choice /c SN /n /m "Remover venoy-bot do PM2? [S/N]: "
if errorlevel 2 goto menu
call pm2.cmd delete venoy-bot
goto result
:save
call pm2.cmd save
goto result
:monitor
echo Feche a janela de monitoramento para voltar ao menu.
start "Monitor PM2 - VenoyBot" /wait cmd.exe /d /c pm2.cmd monit
goto menu
:result
if errorlevel 1 echo [ERRO] A operacao falhou. Confira a mensagem acima.
pause
goto menu
