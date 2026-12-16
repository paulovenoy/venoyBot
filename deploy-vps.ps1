<#
.SYNOPSIS
    Envia as atualizacoes locais para o GitHub e atualiza a VPS automaticamente.
.DESCRIPTION
    1. Salva (commit) e envia (push) as mudancas locais para o GitHub.
    2. Se existir .vps-deploy.json (ou parametros -VpsHost/-VpsUser), conecta via SSH
       na VPS Windows e executa install.ps1 -Update automaticamente.
    3. Caso contrario, basta mandar /atualizar no WhatsApp do bot!
.EXAMPLE
    .\deploy-vps.ps1
    .\deploy-vps.ps1 -Message "feat: comandos de natal"
    .\deploy-vps.ps1 -VpsHost 123.45.67.89 -VpsUser root
#>
param(
    [string]$Message = "",
    [string]$Branch = "main",
    [string]$VpsHost = "",
    [string]$VpsUser = "Administrator",
    [int]$VpsPort = 22,
    [string]$VpsDir = "C:/venoyBot",
    [switch]$SkipSsh
)

$ErrorActionPreference = "Stop"
Set-Location -LiteralPath $PSScriptRoot

Write-Host ""
Write-Host "==> Deploy Venoy Bot -> GitHub & VPS" -ForegroundColor Cyan

# Carrega .vps-deploy.json se existir
$configPath = Join-Path $PSScriptRoot ".vps-deploy.json"
if (Test-Path -LiteralPath $configPath) {
    try {
        $cfg = Get-Content -LiteralPath $configPath -Raw | ConvertFrom-Json
        if (-not $VpsHost -and $cfg.host -and $cfg.host -ne "SEU_IP_DA_VPS") { $VpsHost = $cfg.host }
        if ($cfg.user) { $VpsUser = $cfg.user }
        if ($cfg.port) { $VpsPort = [int]$cfg.port }
        if ($cfg.dir) { $VpsDir = $cfg.dir }
        if ($cfg.branch) { $Branch = $cfg.branch }
        if ($cfg.os -and $cfg.os -ne "windows") { throw "O deploy agora suporta VPS Windows. Ajuste .vps-deploy.json." }
    } catch {
        throw "Nao foi possivel ler .vps-deploy.json: $($_.Exception.Message)"
    }
}

# 1. Commit e Push para o GitHub
$status = & git status --porcelain
if ($status) {
    if (-not $Message) {
        $Message = "chore: atualizacao Venoy Bot ($(Get-Date -Format 'dd/MM/yyyy HH:mm'))"
    }
    Write-Host "==> Adicionando arquivos alterados..." -ForegroundColor Cyan
    & git add -A
    if ($LASTEXITCODE -ne 0) { throw "Falha ao adicionar arquivos ao Git." }
    & git commit -m $Message
    if ($LASTEXITCODE -ne 0) {
        throw "Falha ao criar commit Git."
    }
} else {
    Write-Host "[OK] Nenhuma alteracao pendente para commit." -ForegroundColor Green
}

Write-Host "==> Enviando para o GitHub (origin/$Branch)..." -ForegroundColor Cyan
& git push origin $Branch
if ($LASTEXITCODE -ne 0) {
    throw "Falha ao enviar para o GitHub (git push origin $Branch)."
}
Write-Host "[OK] Codigo enviado ao GitHub!" -ForegroundColor Green

# 2. Atualiza a VPS via SSH se configurado
if (-not $SkipSsh -and $VpsHost) {
    Write-Host ""
    Write-Host "==> Conectando na VPS ($VpsUser@$VpsHost`:$VpsPort) para atualizar..." -ForegroundColor Cyan
    # EncodedCommand preserva caminhos com espacos e colchetes no SSH Windows.
    $safeDir = $VpsDir.Replace("'", "''")
    $safeBranch = $Branch.Replace("'", "''")
    $remoteScript = "& { `$ErrorActionPreference = 'Stop'; Set-Location -LiteralPath '$safeDir'; git pull --ff-only origin '$safeBranch'; if (`$LASTEXITCODE -ne 0) { exit 1 }; & '.\install.ps1' -Update -Branch '$safeBranch' }"
    $encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($remoteScript))
    $remoteCmd = "powershell.exe -NoProfile -EncodedCommand $encoded"

    & ssh -p $VpsPort "$VpsUser@$VpsHost" $remoteCmd
    if ($LASTEXITCODE -ne 0) {
        throw "Falha ao atualizar a VPS via SSH."
    }
    Write-Host ""
    Write-Host "[OK] VPS atualizada e reiniciada com sucesso!" -ForegroundColor Green
} else {
    Write-Host ""
    Write-Host "[DICA] Codigo ja esta no GitHub! Para aplicar na VPS agora:" -ForegroundColor Yellow
    Write-Host "  Opcao 1 (Mais rapida): Mande /atualizar no WhatsApp do proprio bot!" -ForegroundColor White
    Write-Host "  Opcao 2 (Automatico daqui): Copie .vps-deploy.example.json para .vps-deploy.json com o IP da VPS." -ForegroundColor White
    Write-Host "  Opcao 3 (Manual na VPS): git pull --ff-only origin $Branch; .\install.ps1 -Update" -ForegroundColor White
}
