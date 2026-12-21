<div align="center">

<img src="./assets/images/venoy-bot.png" alt="VenoyBot · Venoy Studio" width="760" />

# 💙 VenoyBot

**Figurinhas, moderação e comandos de IA para grupos de WhatsApp.**

[![Node.js](https://img.shields.io/badge/Node.js-22.8%2B-3485FF?style=for-the-badge&logo=node.js&logoColor=white&labelColor=090F20)](https://nodejs.org/)
[![Baileys](https://img.shields.io/badge/Baileys-v7-0066FF?style=for-the-badge&logo=whatsapp&logoColor=white&labelColor=090F20)](https://github.com/WhiskeySockets/Baileys)

[Instalação](#instalação) · [Comandos](#comandos) · [Moderação](#moderação) · [Manutenção](#manutenção)

</div>

## Instalação

No Windows, execute no PowerShell. O instalador verifica Git, Node.js 22.8+ e FFmpeg, instala as dependências e inicia o bot com PM2.

```powershell
git clone https://github.com/paulovenoy/venoyBot.git
cd venoyBot
.\install.ps1
pm2 logs venoy-bot
```

Escaneie o QR Code pelo WhatsApp. O painel web fica em `http://localhost:3000`.

<details>
<summary>Instalar no Android com Termux</summary>

```sh
pkg install git nodejs-lts ffmpeg
termux-setup-storage
git clone https://github.com/paulovenoy/venoyBot.git
cd venoyBot
npm install
npm start
```

</details>

## Comandos

Abra `/menu` no WhatsApp ou consulte `/ajuda <comando>` para ver como usar cada recurso.

| Recurso | Comandos |
|:--|:--|
| Figurinhas e mídia | `/s`, `/som`, `/to-image`, `/to-video` |
| Administração do grupo | `/warn`, `/mute`, `/anti-link`, `/antipalavrao` |
| IA e downloads | `/venoy`, `/resumir`, `/instagram`, `/yt-mp3` |
| Economia, VIP e loja | `/perfil`, `/saldo`, `/vip`, `/venoystore` |

## Moderação

O filtro de figurinhas sexuais e a detecção de discussões ficam **sempre ativos** nos grupos em que o bot está funcionando. Para apagar mensagens e remover membros, o bot precisa ser administrador.

| Comando | Efeito |
|:--|:--|
| `/antipalavrao discussao` | Consulta a regra permanente de ofensas recíprocas. |
| `/antipalavrao add expressão 1, expressão 2` | Ensina palavras ou frases ao filtro deste grupo. |
| `/antipalavrao del expressão 1` | Esquece uma expressão cadastrada. |
| `/antipalavrao acao delete` | Define a ação para um termo cadastrado. Também aceita `warn`, `mute` e `remove`. |
| `/antipalavrao lista` | Mostra as expressões do grupo e as regras ativas. |
| `/antipalavrao on` ou `off` | Configura a ação por mensagem isolada. Ela começa ligada, com exclusão e aviso como ação padrão. |

Se duas pessoas usam **Responder** e cada uma envia uma ofensa à outra em até três minutos, o bot tenta remover as duas. Ele avalia o texto escrito por cada autor e confere os cargos antes da remoção.

O dicionário acompanha o bot e funciona offline. Inclui gírias do grupo como `fdp`, `gozou`, `mijou` e `peito`. A comparação usa palavras inteiras: `respeito` passa pelo filtro. Termos ambíguos da lista externa podem exigir uma expressão dirigida, como `seu burro`. [Lista portuguesa do cuss](./src/data/cuss/pt.js) · [Fonte original](https://github.com/words/cuss/blob/6bab3fef250481e34ba55bc400fac5c6d25f1429/pt.js) · [Licença MIT](./src/data/cuss/LICENSE) · [Regras e gírias adicionais](./src/services/profanity.js)

### Figurinhas com teor sexual

O bot roda o modelo NSFWJS localmente ao receber uma figurinha e examina até três quadros de cada animação. Quando a classificação ultrapassa o limite de confiança, tenta apagar a figurinha e remover o autor. Depois de confirmar a remoção, envia “Hahah, aqui não, tenta em outro grupo, palhaço <3”.

O classificador pode errar ou deixar conteúdo passar entre os quadros analisados. Se a análise falhar, a mensagem segue o fluxo normal do grupo. O comando `/anti-sticker 1` continua disponível para bloquear todas as figurinhas.

## Manutenção

- **Atualizar no Windows** — execute `.\install.ps1 -Update` na pasta do projeto ou envie `/atualizar` como dono do bot.
- **Gerenciar o processo** — use `iniciar-venoyBot.bat` para iniciar ou reiniciar e `comandos-venoyBot.bat` para consultar o status e os logs.
- **Atualizar uma VPS por SSH** — preencha uma cópia de `.vps-deploy.example.json` com o nome `.vps-deploy.json` e execute `.\deploy-vps.ps1`.
- **Liberar grupos temporariamente** — envie `/liberar-grupos 24h` no privado como dono. Consulte o prazo com `/liberar-grupos status`.
- **Testar** — execute `npm test` para a suíte do bot ou `node --test src/test/discussions.test.js` para a moderação de discussões.

Venoy Studio · [Licença ISC](./LICENSE)
