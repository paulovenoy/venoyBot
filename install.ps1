<#
.SYNOPSIS
    Venoy Bot - Instalador automatico para VPS Windows 11
.DESCRIPTION
    Instala Node.js (>= 22.8.0), FFmpeg, Git (se necessario), dependencias npm e PM2,
    configurando o PATH e iniciando o VenoyBot automaticamente.
.EXAMPLE
    .\install.ps1
    irm https://raw.githubusercontent.com/paulovenoy/venoyBot/main/install.ps1 | iex
#>

param(
    [string]$RepoUrl = $(if ($env:REPO_URL) { $env:REPO_URL } else { "https://github.com/paulovenoy/venoyBot.git" }),
    [string]$Branch = $(if ($env:BRANCH) { $env:BRANCH } else { "main" }),
    [string]$InstallDir = $(if ($env:INSTALL_DIR) { $env:INSTALL_DIR } else { Join-Path $env:USERPROFILE "venoyBot" }),
    [switch]$OpenFirewall,
    [switch]$Update,
    [switch]$NoStart
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Write-Step {
    param([string]$Message)
    Write-Host ""
    Write-Host "==> $Message" -ForegroundColor Cyan
}

function Write-Ok {
    param([string]$Message)
    Write-Host "[OK] $Message" -ForegroundColor Green
}

function Write-Warn {
    param([string]$Message)
    Write-Host "[AVISO] $Message" -ForegroundColor Yellow
}

function Test-IsAdmin {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($identity)
    return $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

function Add-ToPathIfMissing {
    param(
        [string]$Dir,
        [ValidateSet("User", "Machine")]
        [string]$Scope = "User"
    )
    if (-not (Test-Path -LiteralPath $Dir)) { return }

    $current = [Environment]::GetEnvironmentVariable("Path", $Scope)
    if (-not $current) { $current = "" }

    $parts = $current.Split(";") | Where-Object { $_ -and $_.Trim() -ne "" }
    $exists = $parts | Where-Object { $_.TrimEnd("\") -ieq $Dir.TrimEnd("\") }
    if (-not $exists) {
        $newPath = ($parts + $Dir) -join ";"
        [Environment]::SetEnvironmentVariable("Path", $newPath, $Scope)
    }
}

function Update-SessionPath {
    $machinePath = [Environment]::GetEnvironmentVariable("Path", "Machine")
    $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
    $combined = @($machinePath, $userPath) -join ";"

    $extraDirs = @(
        (Join-Path $env:ProgramFiles "nodejs"),
        (Join-Path $env:ProgramFiles "Git\cmd"),
        (Join-Path $env:APPDATA "npm"),
        "C:\ffmpeg\bin",
        (Join-Path $env:LOCALAPPDATA "Microsoft\WinGet\Links")
    )

    $wingetPackages = Join-Path $env:LOCALAPPDATA "Microsoft\WinGet\Packages"
    if (Test-Path -LiteralPath $wingetPackages) {
        $ffmpegBins = Get-ChildItem -Path $wingetPackages -Filter "ffmpeg.exe" -Recurse -ErrorAction SilentlyContinue |
            Select-Object -ExpandProperty DirectoryName -Unique
        if ($ffmpegBins) {
            $extraDirs += $ffmpegBins
        }
    }

    foreach ($d in $extraDirs) {
        if ($d -and (Test-Path -LiteralPath $d)) {
            $combined = "$combined;$d"
        }
    }

    $uniqueParts = New-Object System.Collections.Generic.List[string]
    $seen = @{}
    foreach ($p in $combined.Split(";")) {
        $clean = $p.Trim()
        if ($clean -and -not $seen.ContainsKey($clean.ToLowerInvariant())) {
            $seen[$clean.ToLowerInvariant()] = $true
            $uniqueParts.Add($clean)
        }
    }
    $env:Path = ($uniqueParts -join ";")
}

function Test-CommandExists {
    param([string]$Name)
    return $null -ne (Get-Command $Name -ErrorAction SilentlyContinue)
}

function Get-NodeSemVer {
    if (-not (Test-CommandExists "node")) { return $null }
    try {
        $raw = (& node -v).Trim().TrimStart("v")
        return [version]$raw
    } catch {
        return $null
    }
}

function Install-WithWinget {
    param([string]$PackageId, [string]$Label)
    if (-not (Test-CommandExists "winget")) {
        return $false
    }
    Write-Host "Instalando $Label via winget ($PackageId)..."
    & winget install --id $PackageId -e --accept-package-agreements --accept-source-agreements --silent
    if ($LASTEXITCODE -eq 0) {
        Update-SessionPath
        return $true
    }
    return $false
}

function Install-Node22 {
    $minVersion = [version]"22.8.0"
    $currentVer = Get-NodeSemVer
    if ($currentVer -and $currentVer -ge $minVersion) {
        Write-Ok "Node.js ja instalado e compativel: v$currentVer"
        return
    }

    if ($currentVer) {
        Write-Warn "Node.js encontrado (v$currentVer), mas o VenoyBot exige >= 22.8.0. Atualizando..."
    }

    $installed = Install-WithWinget -PackageId "OpenJS.NodeJS.LTS" -Label "Node.js LTS"
    $currentVer = Get-NodeSemVer

    if (-not $installed -or -not $currentVer -or $currentVer -lt $minVersion) {
        Write-Host "Baixando instalador oficial do Node.js 22 (MSI)..."
        $arch = if ([Environment]::Is64BitOperatingSystem) {
            if ($env:PROCESSOR_ARCHITECTURE -eq "ARM64") { "arm64" } else { "x64" }
        } else { "x86" }

        $baseUrl = "https://nodejs.org/dist/latest-v22.x/"
        $sums = (Invoke-WebRequest -Uri "${baseUrl}SHASUMS256.txt" -UseBasicParsing -ErrorAction Stop).Content
        $match = [regex]::Match($sums, "node-v22\.\d+\.\d+-${arch}\.msi")
        if (-not $match.Success) {
            throw "Nao foi possivel localizar o instalador MSI do Node.js 22 ($arch) em $baseUrl"
        }

        $msiName = $match.Value
        $msiPath = Join-Path $env:TEMP $msiName
        Invoke-WebRequest -Uri "${baseUrl}${msiName}" -OutFile $msiPath -UseBasicParsing -ErrorAction Stop

        Write-Host "Executando instalacao silenciosa do $msiName..."
        $proc = Start-Process -FilePath "msiexec.exe" -ArgumentList "/i `"$msiPath`" /qn /norestart" -Wait -PassThru
        Remove-Item -LiteralPath $msiPath -Force -ErrorAction SilentlyContinue
        if ($proc.ExitCode -ne 0) {
            throw "Falha na instalacao do Node.js (msiexec codigo $($proc.ExitCode))."
        }
        Update-SessionPath
    }

    $finalVer = Get-NodeSemVer
    if (-not $finalVer -or $finalVer -lt $minVersion) {
        throw "Node.js >= 22.8.0 nao foi detectado apos a instalacao. Reinicie o terminal e tente novamente."
    }
    Write-Ok "Node.js instalado: v$finalVer"
}

function Install-FFmpeg {
    if (Test-CommandExists "ffmpeg") {
        Write-Ok "FFmpeg ja instalado no PATH."
        return
    }

    $installed = Install-WithWinget -PackageId "Gyan.FFmpeg" -Label "FFmpeg"
    if ($installed -and (Test-CommandExists "ffmpeg")) {
        Write-Ok "FFmpeg instalado via winget."
        return
    }

    Write-Host "Baixando FFmpeg (essentials build) diretamente..."
    $zipUrl = "https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip"
    $zipPath = Join-Path $env:TEMP "ffmpeg-release-essentials.zip"
    $extractTemp = Join-Path $env:TEMP "ffmpeg-extract"
    $targetDir = "C:\ffmpeg"

    if (Test-Path -LiteralPath $extractTemp) {
        Remove-Item -LiteralPath $extractTemp -Recurse -Force
    }

    Invoke-WebRequest -Uri $zipUrl -OutFile $zipPath -UseBasicParsing -ErrorAction Stop
    Expand-Archive -Path $zipPath -DestinationPath $extractTemp -Force -ErrorAction Stop
    Remove-Item -LiteralPath $zipPath -Force -ErrorAction SilentlyContinue

    $innerDir = Get-ChildItem -Path $extractTemp -Directory | Select-Object -First 1
    if (-not $innerDir) {
        throw "Arquivo ZIP do FFmpeg invalido."
    }

    if (Test-Path -LiteralPath $targetDir) {
        Remove-Item -LiteralPath $targetDir -Recurse -Force
    }
    Move-Item -LiteralPath $innerDir.FullName -Destination $targetDir -ErrorAction Stop
    Remove-Item -LiteralPath $extractTemp -Recurse -Force -ErrorAction SilentlyContinue

    $binDir = Join-Path $targetDir "bin"
    $scope = if (Test-IsAdmin) { "Machine" } else { "User" }
    Add-ToPathIfMissing -Dir $binDir -Scope $scope
    Update-SessionPath

    if (-not (Test-CommandExists "ffmpeg")) {
        throw "FFmpeg instalado em $binDir, mas nao foi encontrado no PATH."
    }
    Write-Ok "FFmpeg instalado em $binDir"
}

function Ensure-GitIfNeeded {
    param([bool]$Required)
    if (Test-CommandExists "git") {
        Write-Ok "Git ja instalado."
        return $true
    }
    $installed = Install-WithWinget -PackageId "Git.Git" -Label "Git"
    if ($installed -and (Test-CommandExists "git")) {
        Write-Ok "Git instalado."
        return $true
    }
    if ($Required) {
        throw "Git nao encontrado e winget nao conseguiu instala-lo. Instale o Git ou copie a pasta do venoyBot manualmente para a VPS."
    }
    Write-Warn "Git nao instalado (opcional, pois os arquivos locais ja estao presentes)."
    return $false
}

Write-Host "=====================================================" -ForegroundColor Blue
Write-Host "   VenoyBot V2 - Instalador Windows 11 VPS           " -ForegroundColor Cyan
Write-Host "=====================================================" -ForegroundColor Blue

$isAdmin = Test-IsAdmin
if (-not $isAdmin) {
    Write-Warn "Executando sem privilegios de Administrador. Algumas etapas (ex: Firewall/Tarefa Agendada) podem ser ignoradas."
}

Update-SessionPath

# Detecta se o script ja esta sendo executado dentro da pasta do venoyBot
$localPkg = if ($PSScriptRoot) { Join-Path $PSScriptRoot "package.json" } else { "" }
$runningInsideRepo = $localPkg -and (Test-Path -LiteralPath $localPkg)

if ($runningInsideRepo) {
    $TargetDir = $PSScriptRoot
    Write-Step "Projeto local detectado em: $TargetDir"
} else {
    $TargetDir = $InstallDir
    Write-Step "Modo clone remoto. Destino: $TargetDir"
}

if (-not $Update) {
Write-Step "1/5 Verificando e instalando Node.js >= 22.8.0..."
Install-Node22

Write-Step "2/5 Verificando e instalando FFmpeg..."
Install-FFmpeg
}

Write-Step "3/5 Preparando arquivos do projeto..."
if ($Update) {
    if (-not (Test-Path -LiteralPath (Join-Path $TargetDir ".git"))) {
        throw "Atualizacao exige uma pasta clonada com Git: $TargetDir"
    }
    & git -C $TargetDir pull --ff-only origin $Branch
    if ($LASTEXITCODE -ne 0) { throw "Falha no git pull. Resolva as alteracoes locais antes de atualizar." }
} elseif ($runningInsideRepo) {
    Ensure-GitIfNeeded -Required $false | Out-Null
    Write-Ok "Usando a pasta ja enviada para a VPS: $TargetDir"
} else {
    Ensure-GitIfNeeded -Required $true | Out-Null
    if (Test-Path -LiteralPath (Join-Path $TargetDir ".git")) {
        Write-Host "Atualizando repositorio existente..."
        & git -C $TargetDir fetch origin $Branch
        if ($LASTEXITCODE -ne 0) { throw "Falha ao executar git fetch." }
        & git -C $TargetDir checkout $Branch
        if ($LASTEXITCODE -ne 0) { throw "Falha ao executar git checkout." }
        & git -C $TargetDir pull --ff-only origin $Branch
        if ($LASTEXITCODE -ne 0) { throw "Falha ao executar git pull." }
    } else {
        Write-Host "Clonando $RepoUrl ($Branch)..."
        & git clone --branch $Branch $RepoUrl $TargetDir
        if ($LASTEXITCODE -ne 0) { throw "Falha ao executar git clone." }
    }
}

Set-Location -LiteralPath $TargetDir -ErrorAction Stop

Write-Step "4/5 Instalando dependencias do projeto (npm)..."
& npm ci --omit=dev
if ($LASTEXITCODE -ne 0) {
    throw "Falha ao executar 'npm ci --omit=dev'."
}
Write-Ok "Dependencias npm instaladas."

Write-Step "5/5 Configurando PM2 e inicializacao..."
$npmGlobalDir = Join-Path $env:APPDATA "npm"
Add-ToPathIfMissing -Dir $npmGlobalDir -Scope "User"
Update-SessionPath

if (-not (Test-CommandExists "pm2")) {
    Write-Host "Instalando PM2 globalmente..."
    & npm install -g pm2
    if ($LASTEXITCODE -ne 0) {
        throw "Falha ao instalar PM2."
    }
    Update-SessionPath
}
Write-Ok "PM2 pronto: $(& pm2 -v)"

if ($OpenFirewall -and $isAdmin) {
    Write-Host "Liberando porta 3000 (Painel Web) no Firewall do Windows..."
    $ruleName = "VenoyBot Painel Web (3000)"
    $existingRule = Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
    if (-not $existingRule) {
        New-NetFirewallRule -DisplayName $ruleName -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow | Out-Null
    }
    Write-Ok "Porta 3000 liberada no Firewall."
}

if ($isAdmin -and -not $Update) {
    try {
        $taskName = "VenoyBot-PM2-Autostart"
        $pm2CmdObj = Get-Command pm2.cmd -ErrorAction SilentlyContinue
        if (-not $pm2CmdObj) { $pm2CmdObj = Get-Command pm2 -ErrorAction Stop }
        $pm2Cmd = $pm2CmdObj.Source
        $action = New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c `"$pm2Cmd`" resurrect" -WorkingDirectory $TargetDir
        $trigger = New-ScheduledTaskTrigger -AtLogOn
        $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
        Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Force -ErrorAction Stop | Out-Null
        Write-Ok "Tarefa agendada '$taskName' configurada para restaurar o bot ao entrar no Windows."
    } catch {
        Write-Warn "Nao foi possivel criar a tarefa agendada de inicio automatico: $($_.Exception.Message)"
    }
}

if (-not $NoStart) {
    Write-Step "Iniciando VenoyBot com PM2..."
    $pm2List = & pm2 jlist 2>$null
    $alreadyRunning = $false
    if ($pm2List -and ($pm2List -match '"name"\s*:\s*"venoy-bot"')) {
        $alreadyRunning = $true
    }

    if ($alreadyRunning) {
        & pm2 restart venoy-bot --update-env
    } else {
        & pm2 start src/index.js --name venoy-bot --time --update-env
    }

    if ($LASTEXITCODE -ne 0) {
        throw "Falha ao iniciar o VenoyBot no PM2."
    }

    & pm2 save | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Falha ao salvar a lista do PM2." }
    Write-Ok "VenoyBot rodando em segundo plano via PM2!"
}

Write-Host ""
Write-Host "=====================================================" -ForegroundColor Green
Write-Host "   Instalacao concluida com sucesso!                 " -ForegroundColor Green
Write-Host "=====================================================" -ForegroundColor Green
Write-Host "Pasta:       $TargetDir"
Write-Host "Node.js:     $(& node -v)"
Write-Host "FFmpeg:      $((Get-Command ffmpeg).Source)"
Write-Host "Painel Web:  http://localhost:3000"
Write-Host ""
Write-Host "Comandos uteis no PowerShell / CMD:" -ForegroundColor Cyan
Write-Host "  pm2 logs venoy-bot      -> Ver logs e escanear o QR Code"
Write-Host "  pm2 status              -> Ver status do bot"
Write-Host "  pm2 restart venoy-bot   -> Reiniciar o bot"
Write-Host "  pm2 stop venoy-bot      -> Parar o bot"
Write-Host "  .\install.ps1 -Update   -> Atualizar via Git e reiniciar"
Write-Host ""
Write-Host "Na primeira execucao, rode 'pm2 logs venoy-bot' para escanear o QR Code do WhatsApp." -ForegroundColor Yellow
