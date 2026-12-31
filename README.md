<div align="center">

<img src="./assets/images/venoy-bot.png" alt="VenoyBot · Venoy Studio" width="760" />

# venoyBot

**Mídia, utilidades e administração de comunidades no WhatsApp.**

![Node.js 22.8+](https://img.shields.io/badge/Node.js%2022.8%2B-4169E1?style=flat-square) ![Baileys](https://img.shields.io/badge/Baileys-111827?style=flat-square) ![FFmpeg](https://img.shields.io/badge/FFmpeg-4169E1?style=flat-square)

Responda a uma foto com `/s` para criar uma figurinha no WhatsApp. Para um vídeo com áudio, use `/som`.

[Primeiros passos](#primeiros-passos) · [Instalação](#instalação) · [Comandos](#comandos) · [Moderação](#moderação) · [Painel web](#painel-web) · [Manutenção](#manutenção)

</div>

---

## Visão geral

O venoyBot reúne criação de figurinhas, utilidades para conversas e ferramentas de moderação por grupo, com painel web para administração de uma instância própria.

| Recurso | Experiência |
| :--- | :--- |
| **Mídia** | Criação e conversão de figurinhas e vídeos. |
| **Comunidades** | Configurações independentes e moderação por grupo. |
| **Administração** | Painel web e ferramentas de manutenção. |

> Use uma conta autorizada, respeite a privacidade dos participantes e mantenha credenciais e backups fora do repositório.

## Primeiros passos

O bot se conecta pelo Baileys. Cada grupo tem suas próprias regras de moderação. Depois de parear a conta, abra o [painel web](#painel-web) para acompanhar os grupos.

| Para começar | No WhatsApp |
|:--|:--|
| Fazer a primeira figurinha | Responda a uma foto com `/s`. Para manter o som, responda a um vídeo com áudio usando `/som`. |
| Preparar um grupo | Adicione o bot a um grupo liberado, dê a ele o cargo de administrador e envie `/antipalavrao lista` para conferir as regras. |
| Conhecer os recursos | Abra `/menu` para navegar por categoria. Use `/menu tudo` para ver o catálogo ou `/ajuda som` para consultar um comando. |

## Instalação

No Windows, execute no PowerShell. O instalador verifica Git, Node.js 22.8+ e FFmpeg, instala as dependências e inicia o bot com PM2.

```powershell
git clone https://github.com/paulovenoy/venoyBot.git
cd venoyBot
.\install.ps1
pm2 logs venoy-bot
```

No celular, abra **WhatsApp → Aparelhos conectados → Conectar um aparelho** e escaneie o QR Code exibido nos logs. Depois da conexão, abra o painel no computador que executa o bot. O endereço padrão é `http://localhost:3000`.

<details>
<summary>Executar manualmente com Node.js</summary>

Com Git, Node.js 22.8 ou superior e FFmpeg no `PATH`, rode na pasta clonada:

```sh
npm ci
npm start
```

O QR Code aparece no terminal. Durante o desenvolvimento, `npm run dev` reinicia o processo quando os arquivos de `src/` mudam.

</details>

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

Os exemplos usam o prefixo padrão `/`. Se o dono configurar outro prefixo, use-o no início de cada comando.

| Recurso | Comandos |
|:--|:--|
| Figurinhas e conversão | `/s` transforma foto, GIF ou vídeo em figurinha. `/som` aceita áudio de até 30 segundos. `/pack` reúne figurinhas em pacotes. |
| IA | `/venoy` responde a perguntas. Para resumir um texto do grupo, responda à mensagem com `/resumir`. |
| Downloads | Envie `/instagram` seguido do link de um Reel. Consulte `/ajuda yt-mp3` ou `/ajuda yt-mp4` para as opções de áudio e vídeo. |
| Economia e jogos | Use `/perfil` e `/saldo` para consultar a conta, `/daily` para a recompensa diária e `/rank` para a classificação. |
| VIP e loja | `/vip` apresenta os planos disponíveis. `/venoystore` abre a loja oficial. |
| Administração | `/welcome 1` liga as boas-vindas. `/anti-link 1` ativa o filtro de convites. Para registrar uma advertência, use `/warn @usuario motivo`. |

**Acesso aos grupos.** O dono pode enviar `/liberar-grupos 24h` no privado para liberar os recursos de grupo por um período. Use `/liberar-grupos status` para consultar o prazo ou `/liberar-grupos off` para encerrá-lo. Grupos desligados individualmente continuam desligados durante a liberação.

## Moderação

O filtro de figurinhas sexuais e a detecção de discussões ficam **sempre ativos** nos grupos em que o bot está funcionando. Para apagar mensagens e remover membros, o bot precisa ser administrador.

### Palavrões e discussões

| Comando | Efeito |
|:--|:--|
| `/antipalavrao discussao` | Consulta a regra permanente de ofensas recíprocas. |
| `/antipalavrao add expressão 1, expressão 2` | Ensina palavras ou frases ao filtro deste grupo. |
| `/antipalavrao del expressão 1` | Esquece uma expressão cadastrada. |
| `/antipalavrao acao delete` | Define a ação para um termo cadastrado. Também aceita `warn`, `mute` e `remove`. |
| `/antipalavrao lista` | Mostra as expressões do grupo e as regras ativas. |
| `/antipalavrao on` ou `off` | Configura a ação por mensagem isolada. Ela começa ligada, com exclusão e aviso como ação padrão. |

**Mensagem isolada.** Com a ação padrão, o bot tenta apagar a mensagem e envia um aviso. Para aplicar advertências no grupo, use `/antipalavrao acao warn`. Ao atingir o limite de advertências, o bot tenta remover o membro.

A moderação de texto funciona também em grupos sem VIP ou com a liberação temporária vencida. Grupos desligados explicitamente e mensagens do próprio bot, do dono ou de administradores ficam de fora.

**Discussão.** Se duas pessoas usam **Responder** e cada uma envia uma ofensa à outra em até três minutos, o bot tenta remover as duas. Ele avalia o texto escrito por cada autor e confere os cargos antes da remoção. Uma pessoa que apenas recebeu uma provocação não entra na contagem.

O dicionário acompanha o bot e funciona offline. Inclui gírias do grupo como `fdp`, `gozou`, `mijou` e `peito`. A comparação usa palavras inteiras: `respeito` passa pelo filtro. Termos ambíguos da lista externa podem exigir uma expressão dirigida, como `seu burro`. [Lista portuguesa do cuss](./src/data/cuss/pt.js) · [Fonte original](https://github.com/words/cuss/blob/6bab3fef250481e34ba55bc400fac5c6d25f1429/pt.js) · [Licença MIT](./src/data/cuss/LICENSE) · [Regras e gírias adicionais](./src/services/profanity.js)

### Figurinhas com teor sexual

O bot roda o modelo NSFWJS localmente ao receber uma figurinha e examina até três quadros de cada animação. Quando a classificação ultrapassa o limite de confiança, tenta apagar a figurinha e remover o autor. Depois de confirmar a remoção, envia “Hahah, aqui não, tenta em outro grupo, palhaço <3”.

O classificador pode errar ou deixar conteúdo passar entre os quadros analisados. Se a análise falhar, a mensagem segue o fluxo normal do grupo. O comando `/anti-sticker 1` continua disponível para bloquear todas as figurinhas.

## Painel web

Abra `http://localhost:3000` na máquina do bot. Se a porta estiver ocupada, consulte os logs para ver o endereço escolhido. A variável de ambiente `PANEL_PORT` define a porta preferida.

| Área | O que você encontra |
|:--|:--|
| Visão geral e logs | Estado da conexão com o WhatsApp, tempo em execução, consumo de memória e mensagens do processo. |
| Grupos | Ativação por grupo, boas-vindas, bloqueio de links, figurinhas automáticas, nome do pack e regras de palavrões. |
| Usuários e VIP | Consulta de membros e planos, gestão do acesso de usuários e grupos. |
| Comunicação | Transmissões para grupos e privados e envio de mensagens a um contato. |

## Manutenção

- **Atualizar no Windows** — execute `.\install.ps1 -Update` na pasta do projeto ou envie `/atualizar` como dono do bot.
- **Gerenciar o processo** — use `iniciar-venoyBot.bat` para iniciar ou reiniciar e `comandos-venoyBot.bat` para consultar o status e os logs.
- **Atualizar uma VPS por SSH** — preencha uma cópia de `.vps-deploy.example.json` com o nome `.vps-deploy.json` e execute `.\deploy-vps.ps1`.
- **Testar** — execute `npm test` para a suíte do projeto. Para verificar só as duas proteções permanentes, rode `node --test src/test/discussions.test.js src/test/sticker-moderation.test.js`.

<details>
<summary>Diagnóstico rápido</summary>

| Sintoma | Onde conferir |
|:--|:--|
| O bot iniciou, mas falta conectar o WhatsApp | Abra `pm2 logs venoy-bot` e escaneie o QR Code mais recente. Uma sessão já conectada reutiliza as credenciais salvas. |
| Um grupo não responde | Confira no painel se o grupo está ligado e se tem acesso aos recursos. Para a liberação temporária, consulte `/liberar-grupos status` no privado como dono. |
| O filtro detectou conteúdo, mas a remoção falhou | Confira o cargo do bot no grupo e consulte o log da tentativa. |
| A conversão de vídeo falha | Execute `ffmpeg -version` no ambiente em que o bot roda para verificar se o executável está acessível. |

</details>

### Onde encontrar cada parte

| Caminho | Conteúdo |
|:--|:--|
| [src/commands](./src/commands) | Comandos separados por permissão: membro, administrador e dono. |
| [src/config.js](./src/config.js) | Configuração de identidade do bot e do dono, prefixo e provedores de IA. |
| [src/services](./src/services) | Processamento de mídia, moderação, economia, pagamentos e integrações. |
| [src/panel](./src/panel) | Interface web, servidor HTTP e rotas da API do painel. |
| [src/test](./src/test) | Testes de comandos, moderação, painel e serviços. |

Os dados locais dos grupos ficam em `database/`. A sessão do WhatsApp fica em `assets/auth/baileys/`. Ao migrar de servidor, preserve essas pastas em um backup privado para manter as configurações e o pareamento.

Venoy Studio · [Licença ISC](./LICENSE)

---

<div align="center">

**VENOY STUDIO · PAULO VENOY**

[Perfil](https://github.com/paulovenoy) · [Venoy Studio](https://venoystudio.online/) · [Instagram](https://instagram.com/paulovenoy)

</div>
