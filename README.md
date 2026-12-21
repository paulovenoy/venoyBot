<div align="center">

<img src="./assets/images/venoy-bot.png" alt="Venoy Bot" width="760" />

# 🔵 VenoyBot V2

**Bot multifuncional de WhatsApp com Baileys v7, figurinhas com som nativo, menu interativo, moderação avançada, VIP/PIX e Painel Executivo Web.**

[![Versão](https://img.shields.io/badge/Versão-7.11.0-0066FF?style=for-the-badge&labelColor=05080F)](https://github.com/paulovenoy/venoyBot)
[![Node.js](https://img.shields.io/badge/Node.js-22%2B-10B981?style=for-the-badge&logo=node.js&logoColor=white&labelColor=05080F)](https://nodejs.org)
[![Baileys](https://img.shields.io/badge/Baileys-v7-0EA5E9?style=for-the-badge&logo=whatsapp&logoColor=white&labelColor=05080F)](https://github.com/WhiskeySockets/Baileys)
[![Licença](https://img.shields.io/badge/Licença-ISC-64748B?style=for-the-badge&labelColor=05080F)](./LICENSE)

<br/>

[✨ Recursos](#-recursos) • [🚀 Instalação](#-instalação) • [☁️ VPS](#️-deploy-na-vps) • [🛍️ VenoyStore](#️-venoystore) • [📁 Estrutura](#-estrutura-do-projeto) • [🧪 Testes](#-testes-e-manutenção)

</div>

---

## 📌 Visão Geral

O **VenoyBot V2** é um bot de WhatsApp construído sobre **Node.js (ESM)** + **Baileys v7**, com arquitetura modular por arquivos. Cada comando é isolado em seu próprio módulo, com permissões automáticas por diretório:

| Camada | Caminho | Função |
|:--|:--|:--|
| 👑 Owner | `src/commands/owner/` | Dono: `/reiniciar`, `/on`, `/off`, `/exec`, `/aviso`, `/add-vip`, `/painel-web` |
| 🛡️ Admin | `src/commands/admin/` | Moderação: `/ban`, `/promover`, `/mute`, `/warn`, `/antipalavrao`, `/anti-link`, `/welcome` |
| 👥 Member | `src/commands/member/` | +200 comandos: figurinhas, IA, downloads, economia, jogos, utilidades, canvas |

---

## ✨ Recursos

<table>
<tr>
<td width="50%">

### 🎛️ Menu & UX
- Menu interativo por botões (`/menu`)
- Ajuda por comando (`/ajuda <comando>`)
- Navegação por categorias via `nativeFlowMessage`

### 🎭 Figurinhas
- `/som` figurinha com áudio nativo (até 30s)
- `/s`, `/to-video`, `/to-image`, `/to-mp3`, `/to-gif`
- `/rename`, `/pack`, `/padd`, `/attp`, `/brat`, `/ttp`
- `/fake-chat`

### 🛡️ Moderação
- `/antipalavrao` por grupo (lista própria)
- Ações: `delete`, `warn`, `mute`, `remove`
- `/anti-link`, `/welcome`, `/abrir`, `/fechar`
- Normalização de acentos no filtro

</td>
<td width="50%">

### 🤖 Inteligência Artificial
- `/venoy`, `/gemini`, `/gpt-5-mini`
- `/resumir`, `/flux`, `/ia-sticker`

### 📥 Downloads & Mídia
- `/tik-tok`, `/instagram`, `/facebook`
- `/pinterest`, `/play-audio`, `/play-video`
- `/yt-mp3`, `/yt-mp4`

### 💰 Economia & Jogos
- vCoins: `/perfil`, `/saldo`, `/daily`, `/trabalhar`
- `/minerar`, `/cacaniquel`, `/loja`, `/rank`
- `/quiz`, `/ship`, `/enquete`

</td>
</tr>
</table>

### 🧰 Utilidades
`/github` • `/letra` • `/dicionario` • `/voz` • `/clima` • `/dolar` • `/qrcode` • `/traduzir` • `/cep` • `/pokemon` • `/anime` • `/horoscopo`

---

## 🛍️ VenoyStore

<div align="center">

**Loja oficial do Venoy:** [venoystore.sharpify.online](https://venoystore.sharpify.online/)

</div>

- ⚡ **Entrega automática**
- 👥 **+1000 usuários satisfeitos**
- 🎬 Assinaturas, streaming e serviços digitais
- 🤖 Comando no bot: `/venoystore` (aliases: `/loja`, `/store`)
- 📢 Anúncios automáticos do bot incluem botão/link da loja

---

## 🖥️ Painel Executivo Web

Ao iniciar o bot, o painel fica disponível em `http://localhost:3000`:

- 📊 **Visão geral**: conexão, uptime, RAM, grupos ativos, membros alcançados
- 👥 **Gestão de grupos**: foto, nome, prefixo, pack/autor, welcome, anti-link, auto-sticker, only-admin
- 🚫 **Antipalavrão por grupo**: lista própria, importação PT-BR, ação automática, mensagem custom
- 💎 **Usuários/VIP**: foto, status VIP, plano, carteira, banco, nível, XP, conquistas
- 📣 **Comunicação & Ops**: transmissões, logs ao vivo, backup JSON (`/api/system/backup`)

---

## 🚀 Instalação

### Pré-requisitos

- **Node.js** `>= 22.8.0`
- **FFmpeg** no `PATH` (stickers, áudio e vídeo)
- **Git**

### 💻 Windows / VPS Windows

No PowerShell, dentro da pasta clonada do projeto:

```powershell
git clone https://github.com/paulovenoy/venoyBot.git
cd venoyBot
.\install.ps1
```

O instalador verifica Node.js >= 22.8.0, Git e FFmpeg, instala as dependências com `npm ci` e inicia o processo `venoy-bot` no PM2. Algumas instalações exigem PowerShell como administrador. Use `pm2 logs venoy-bot` para escanear o QR Code. Trocar o número: `npm run trocar-numero`.

### 🎛️ Gerenciar com dois cliques

- `iniciar-venoyBot.bat`: inicia o bot ou reinicia o processo já cadastrado e salva a lista do PM2.
- `comandos-venoyBot.bat`: menu para status, logs, reiniciar, iniciar, parar, remover, salvar e monitorar.

Os dois scripts usam a própria pasta como diretório do bot, inclusive em caminhos com espaços e colchetes, como `D:\[VENOY]\[Venoy Studio]\venoyBot`. Node.js, PM2 e dependências devem estar instalados. O processo executa `src/index.js`.

## ☁️ Deploy na VPS

### Enviar alterações ao GitHub

No computador de desenvolvimento:

```powershell
.\deploy-vps.ps1 -Message "chore: atualiza VenoyBot" -SkipSsh
```

Para atualizar também uma VPS Windows por SSH, copie `.vps-deploy.example.json` para `.vps-deploy.json` e configure host, usuário, porta e caminho real da instalação. A VPS precisa ter o servidor OpenSSH configurado. Execute `.\deploy-vps.ps1`. A configuração local é ignorada pelo Git.

### Atualizar na VPS Windows

No PowerShell, dentro da pasta do bot:

```powershell
git pull --ff-only origin main
if ($LASTEXITCODE -eq 0) { .\install.ps1 -Update }
```

O modo `-Update` busca o código, instala os pacotes do lockfile e reinicia o PM2. Se houver conflito com alterações locais, interrompe a atualização para que você resolva antes de continuar. Também é possível enviar `/atualizar` pelo WhatsApp como dono do bot.

```powershell
pm2 logs venoy-bot
pm2 restart venoy-bot
pm2 stop venoy-bot
pm2 save
```

---

### 📱 Termux (Android)

```sh
pkg update -y && pkg upgrade -y && pkg install git nodejs-lts ffmpeg -y
termux-setup-storage
git clone https://github.com/paulovenoy/venoyBot.git
cd venoyBot
npm install
npm start
```

---

## 📁 Estrutura do Projeto

```text
venoyBot/
├── 📂 assets/
│   ├── images/              # Imagens e banner
│   └── stickers/            # Figurinhas base
├── 📂 database/             # Persistência local JSON (runtime, ignorada no git)
├── 📂 scripts/              # Verificação e limpeza
├── 📂 src/
│   ├── commands/
│   │   ├── admin/           # Moderação de grupos
│   │   ├── member/          # Comandos públicos
│   │   └── owner/           # Comandos do dono
│   ├── middlewares/         # Processamento de mensagens/eventos
│   ├── panel/               # Painel Executivo Web (HTTP/API/UI)
│   ├── services/            # Stickers, PIX, IA, cache, sub-bots
│   ├── test/                # Testes automatizados
│   ├── utils/               # Loader, DB, menu interativo, logger
│   ├── config.js            # Configurações principais
│   ├── index.js             # Entrada
│   └── menu.js              # Catálogo/formatação do menu
├── install.ps1              # Instalação e atualização Windows (-Update)
├── deploy-vps.ps1           # Publicação GitHub e deploy SSH Windows
├── iniciar-venoyBot.bat     # Iniciar/reiniciar com PM2
├── comandos-venoyBot.bat    # Menu de gerenciamento PM2
├── package.json
└── README.md
```

---

## 🧪 Testes e Manutenção

```bash
# Suíte completa
npm test

# Testes unitários (Node Test Runner)
npm run test:all

# Limpar temporários
npm run clean
```

---

## 📜 Licença

Este projeto pertence à **Venoy Studio** (Paulo Venoy) e é distribuído sob a licença **ISC**.  
Consulte [LICENSE](./LICENSE) para mais detalhes.

<div align="center">

**🔵 VenoyBot V2** — feito com foco em performance, automação e experiência premium no WhatsApp.

</div>

### Liberação temporária nos grupos

No privado do bot, o dono pode enviar `/liberar-grupos 24h` para liberar os recursos de grupo por 24 horas. O comando aceita minutos (`30m`), horas (`24h`) e dias (`7d`). Um novo prazo conta a partir do envio. Consulte com `/liberar-grupos status` ou encerre com `/liberar-grupos off`. O prazo persiste após reiniciar. Grupos desligados explicitamente pelo painel ou por comando continuam desligados. As conversas privadas seguem os planos habituais.
