<#
.SYNOPSIS
    Venoy Bot - Atualizador para VPS Windows 11
#>

param(
    [string]$Branch = $(if ($env:BRANCH) { $env:BRANCH } else { "main" }),
    [string]$ProcessName = $(if ($env:PROCESS_NAME) { $env:PROCESS_NAME } else { "venoy-bot" })
)

$ErrorActionPreference = "Continue"
$AppDir = $PSScriptRoot

Write-Host "==> Venoy Bot Updater (Windows)" -ForegroundColor Cyan
Write-Host "Dir: $AppDir"
Write-Host "Branch: $Branch"

Set-Location -LiteralPath $AppDir

if (-not (Test-Path -LiteralPath ".git")) {
    Write-Error "Este diretorio nao e um repositorio Git: $AppDir"
    exit 1
}

Write-Host "==> Salvando alteracoes locais (stash, se houver)..."
& git stash push -m ("auto-update-" + (Get-Date -Format "yyyyMMdd-HHmmss")) 2>$null | Out-Null

Write-Host "==> Baixando atualizacoes..."
& git fetch origin $Branch
& git checkout $Branch
& git pull --ff-only origin $Branch
if ($LASTEXITCODE -ne 0) {
    throw "Falha ao atualizar repositorio Git."
}

Write-Host "==> Instalando dependencias..."
& npm install --omit=dev
if ($LASTEXITCODE -ne 0) {
    throw "Falha ao instalar dependencias npm."
}

if (Get-Command pm2 -ErrorAction SilentlyContinue) {
    Write-Host "==> Reiniciando processo PM2: $ProcessName"
    $pm2List = & pm2 jlist 2>$null
    if ($pm2List -and ($pm2List -match "`"name`"\s*:\s*`"$ProcessName`"")) {
        & pm2 restart $ProcessName --update-env
    } else {
        & pm2 start src/index.js --name $ProcessName --time --update-env
    }
    & pm2 save | Out-Null
} else {
    Write-Warning "PM2 nao encontrado. Inicie manualmente com: npm start"
}

Write-Host "[OK] Atualizacao concluida." -ForegroundColor Green
