/**
 * Funções diversas.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import axios from "axios";
import { delay, downloadContentFromMessage } from "baileys";
import { writeFile } from "fs/promises";
import { exec } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { pathToFileURL } from "node:url";
import { ASSETS_DIR, COMMANDS_DIR, PREFIX, TEMP_DIR } from "../config.js";
import { errorLog } from "./logger.js";

export function question(message) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => rl.question(message, resolve));
}

export const ACCEPTED_PREFIXES = ["/", ".", "!", "#", "="];

export function getPhoneFromLid(lid) {
  if (!lid) return null;
  const cleanLid = onlyNumbers(lid);
  if (!cleanLid) return null;
  if (cleanLid === "27153320140829" || cleanLid === "266704735211728") {
    return "5521964873131";
  }
  const mappingFile = path.resolve(ASSETS_DIR, "auth", "baileys", `lid-mapping-${cleanLid}_reverse.json`);
  if (fs.existsSync(mappingFile)) {
    try {
      const phone = JSON.parse(fs.readFileSync(mappingFile, "utf8"));
      return phone ? String(phone).trim() : null;
    } catch {}
  }
  return null;
}

export function extractDataFromMessage(webMessage) {
  const rawMsg =
    webMessage?.message?.ephemeralMessage?.message ||
    webMessage?.message?.viewOnceMessage?.message ||
    webMessage?.message?.viewOnceMessageV2?.message ||
    webMessage?.message?.documentWithCaptionMessage?.message ||
    webMessage?.message;

  const textMessage = rawMsg?.conversation;
  const extendedTextMessage = rawMsg?.extendedTextMessage;
  const extendedTextMessageText = extendedTextMessage?.text;
  const imageTextMessage = rawMsg?.imageMessage?.caption;
  const videoTextMessage = rawMsg?.videoMessage?.caption;

  // Suporte nativo a respostas de botões e menus interativos (WhatsApp Native Flow / Buttons / List)
  let interactiveReplyText = "";
  if (rawMsg?.buttonsResponseMessage) {
    interactiveReplyText =
      rawMsg.buttonsResponseMessage.selectedButtonId ||
      rawMsg.buttonsResponseMessage.selectedDisplayText ||
      "";
  } else if (rawMsg?.listResponseMessage) {
    interactiveReplyText =
      rawMsg.listResponseMessage.singleSelectReply?.selectedRowId ||
      rawMsg.listResponseMessage.title ||
      "";
  } else if (rawMsg?.templateButtonReplyMessage) {
    interactiveReplyText =
      rawMsg.templateButtonReplyMessage.selectedId ||
      rawMsg.templateButtonReplyMessage.selectedDisplayText ||
      "";
  } else if (rawMsg?.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson) {
    try {
      const parsed = JSON.parse(rawMsg.interactiveResponseMessage.nativeFlowResponseMessage.paramsJson);
      interactiveReplyText = parsed?.id || parsed?.selectedRowId || "";
    } catch {}
  }

  let fullMessage =
    textMessage ||
    extendedTextMessageText ||
    imageTextMessage ||
    videoTextMessage ||
    interactiveReplyText ||
    "";

  const contextInfo =
    extendedTextMessage?.contextInfo ||
    rawMsg?.imageMessage?.contextInfo ||
    rawMsg?.videoMessage?.contextInfo ||
    rawMsg?.stickerMessage?.contextInfo ||
    rawMsg?.audioMessage?.contextInfo ||
    rawMsg?.documentMessage?.contextInfo ||
    rawMsg?.contextInfo;

  const quotedRaw =
    contextInfo?.quotedMessage?.ephemeralMessage?.message ||
    contextInfo?.quotedMessage?.viewOnceMessage?.message ||
    contextInfo?.quotedMessage?.viewOnceMessageV2?.message ||
    contextInfo?.quotedMessage?.documentWithCaptionMessage?.message ||
    contextInfo?.quotedMessage;

  const isReply = !!contextInfo && !!quotedRaw;

  const replyLid =
    !!contextInfo && !!contextInfo.participant
      ? contextInfo.participant
      : null;

  const replyTextType1 = quotedRaw?.conversation;
  const replyTextType2 = quotedRaw?.extendedTextMessage?.text;
  const replyTextType3 = quotedRaw?.imageMessage?.caption;
  const replyTextType4 = quotedRaw?.videoMessage?.caption;

  const replyText =
    replyTextType1 || replyTextType2 || replyTextType3 || replyTextType4 || "";

  const fromMe = !!webMessage?.key?.fromMe;

  const rawParticipant =
    webMessage?.key?.participant || webMessage?.key?.remoteJid || "";

  const userLid = rawParticipant.replace(/:[0-9]+@/g, "@");

  const rawParticipantAlt =
    webMessage?.key?.participantAlt ||
    webMessage?.participantAlt ||
    webMessage?.key?.remoteJidAlt ||
    "";
  const userAlt = rawParticipantAlt ? rawParticipantAlt.replace(/:[0-9]+@/g, "@") : "";

  // Se o userLid for um LID e houver mapeamento reverso para o telefone real, resolve
  const resolvedPhone = getPhoneFromLid(userLid) || getPhoneFromLid(rawParticipant);
  const userPhone = resolvedPhone ? `${resolvedPhone}@s.whatsapp.net` : userAlt;

  const [command, ...args] = fullMessage.split(" ");
  const firstChar = (command || "").charAt(0);
  const isAcceptedPrefix = ACCEPTED_PREFIXES.includes(firstChar);
  const prefix = isAcceptedPrefix ? firstChar : (command.startsWith(PREFIX) ? PREFIX : "");

  let commandWithoutPrefix = command;
  if (isAcceptedPrefix) {
    commandWithoutPrefix = command.slice(1);
  } else if (PREFIX && command.startsWith(PREFIX)) {
    commandWithoutPrefix = command.replace(new RegExp(`^[${PREFIX}]+`), "");
  }

  return {
    args: splitByCharacters(args.join(" "), ["\\", "|", "/"]),
    commandName: formatCommand(commandWithoutPrefix),
    fullArgs: args.join(" "),
    fullMessage,
    isReply,
    prefix,
    remoteJid: webMessage?.key?.remoteJid,
    replyLid,
    replyText,
    userLid,
    userAlt,
    userPhone,
    fromMe,
  };
}

export function splitByCharacters(str, characters) {
  characters = characters.map((char) => (char === "\\" ? "\\\\" : char));
  const regex = new RegExp(`[${characters.join("")}]`);

  return str
    .split(regex)
    .map((str) => str.trim())
    .filter(Boolean);
}

export function formatCommand(text) {
  return onlyLettersAndNumbers(
    removeAccentsAndSpecialCharacters(text.toLocaleLowerCase().trim()),
  );
}

export function isGroup(remoteJid) {
  return remoteJid.endsWith("@g.us");
}

export function onlyLettersAndNumbers(text) {
  return text.replace(/[^a-zA-Z0-9]/g, "");
}

export function removeAccentsAndSpecialCharacters(text) {
  if (!text) return "";

  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function baileysIs(webMessage, context) {
  return !!getContent(webMessage, context);
}

export function getContent(webMessage, context) {
  const rawMsg =
    webMessage?.message?.ephemeralMessage?.message ||
    webMessage?.message?.viewOnceMessage?.message ||
    webMessage?.message?.viewOnceMessageV2?.message ||
    webMessage?.message?.documentWithCaptionMessage?.message ||
    webMessage?.message;

  const contextInfo =
    rawMsg?.extendedTextMessage?.contextInfo ||
    rawMsg?.imageMessage?.contextInfo ||
    rawMsg?.videoMessage?.contextInfo ||
    rawMsg?.stickerMessage?.contextInfo ||
    rawMsg?.audioMessage?.contextInfo ||
    rawMsg?.documentMessage?.contextInfo ||
    rawMsg?.contextInfo;

  const quotedRaw =
    contextInfo?.quotedMessage?.ephemeralMessage?.message ||
    contextInfo?.quotedMessage?.viewOnceMessage?.message ||
    contextInfo?.quotedMessage?.viewOnceMessageV2?.message ||
    contextInfo?.quotedMessage?.documentWithCaptionMessage?.message ||
    contextInfo?.quotedMessage;

  const directContent =
    rawMsg?.[`${context}Message`] ||
    webMessage?.message?.[`${context}Message`];

  if (directContent) return directContent;

  const quotedContent =
    quotedRaw?.[`${context}Message`] ||
    contextInfo?.quotedMessage?.[`${context}Message`];

  if (quotedContent) return quotedContent;

  // Suporte a mídia encapsulada em documentos (ex: documentMessage com mimetype image/ ou video/)
  if (context === "image") {
    if (rawMsg?.documentMessage?.mimetype?.startsWith("image/")) return rawMsg.documentMessage;
    if (quotedRaw?.documentMessage?.mimetype?.startsWith("image/")) return quotedRaw.documentMessage;
  }
  if (context === "video") {
    if (rawMsg?.documentMessage?.mimetype?.startsWith("video/")) return rawMsg.documentMessage;
    if (quotedRaw?.documentMessage?.mimetype?.startsWith("video/")) return quotedRaw.documentMessage;
  }
  if (context === "audio") {
    if (rawMsg?.documentMessage?.mimetype?.startsWith("audio/")) return rawMsg.documentMessage;
    if (quotedRaw?.documentMessage?.mimetype?.startsWith("audio/")) return quotedRaw.documentMessage;
  }

  return null;
}

export async function downloadImageMessage(message, context = "image", timeoutMs = 25000) {
  if (!message) return null;

  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`Timeout ao baixar mídia (${context}) após ${timeoutMs / 1000}s`)),
      timeoutMs
    );
  });

  const downloadTask = (async () => {
    const stream = await downloadContentFromMessage(message, context);
    const chunks = [];
    for await (const chunk of stream) {
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  })();

  try {
    return await Promise.race([downloadTask, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function download(webMessage, fileName, context, extension, timeoutMs = 25000) {
  const content = getContent(webMessage, context);

  if (!content) {
    return null;
  }

  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`Timeout ao baixar mídia (${context}) após ${timeoutMs / 1000}s`)),
      timeoutMs
    );
  });

  const downloadTask = (async () => {
    const stream = await downloadContentFromMessage(content, context);
    const chunks = [];
    for await (const chunk of stream) {
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  })();

  try {
    const buffer = await Promise.race([downloadTask, timeoutPromise]);

    if (!fs.existsSync(TEMP_DIR)) {
      fs.mkdirSync(TEMP_DIR, { recursive: true });
    }

    const filePath = path.resolve(TEMP_DIR, `${fileName}.${extension}`);
    await writeFile(filePath, buffer);
    return filePath;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function readDirectoryRecursive(dir) {
  const results = [];
  const list = fs.readdirSync(dir, { withFileTypes: true });

  for (const item of list) {
    const itemPath = path.join(dir, item.name);
    if (item.isDirectory()) {
      results.push(...readDirectoryRecursive(itemPath));
    } else if (
      !item.name.startsWith("_") &&
      (item.name.endsWith(".js") || item.name.endsWith(".ts"))
    ) {
      results.push(itemPath);
    }
  }

  return results;
}

// Cache em memória dos comandos importados e indexação rápida por nome
let cachedCommandImports = null;
const commandLookupCache = new Map();

export function clearCommandCache() {
  cachedCommandImports = null;
  commandLookupCache.clear();
}

export async function findCommandImport(commandName) {
  const formattedTarget = formatCommand(commandName);
  if (!formattedTarget) {
    return { type: "", command: null };
  }

  // Resposta instantânea da memória (O(1)) se já indexado
  if (commandLookupCache.has(formattedTarget)) {
    return commandLookupCache.get(formattedTarget);
  }

  const command = await readCommandImports();

  let typeReturn = "";
  let targetCommandReturn = null;

  for (const [type, commands] of Object.entries(command)) {
    if (!commands.length) {
      continue;
    }

    try {
      const targetCommand = commands.find((cmd) => {
        if (!cmd?.commands || !Array.isArray(cmd.commands)) {
          errorLog(
            `Erro no comando do tipo "${type}": A propriedade "commands" precisa existir ser um ["array"] com os nomes dos comandos! Arquivo errado: ${cmd.name}.js`,
          );

          return false;
        }

        return cmd.commands
          .map((cmdName) => formatCommand(cmdName))
          .includes(formattedTarget);
      });

      if (targetCommand) {
        typeReturn = type;
        targetCommandReturn = targetCommand;
        break;
      }
    } catch (error) {
      console.error(`Erro ao processar comandos do tipo "${type}":`, error);
    }
  }

  const result = {
    type: typeReturn,
    command: targetCommandReturn,
  };

  if (targetCommandReturn) {
    commandLookupCache.set(formattedTarget, result);
  }

  return result;
}

export async function readCommandImports(forceReload = false) {
  if (cachedCommandImports && !forceReload) {
    return cachedCommandImports;
  }

  const subdirectories = fs
    .readdirSync(COMMANDS_DIR, { withFileTypes: true })
    .filter((directory) => directory.isDirectory())
    .map((directory) => directory.name);

  const commandImports = {};

  await Promise.all(
    subdirectories.map(async (subdir) => {
      const subdirectoryPath = path.join(COMMANDS_DIR, subdir);

      const files = await Promise.all(
        readDirectoryRecursive(subdirectoryPath).map(async (filePath) => {
          try {
            const module = await import(pathToFileURL(filePath).href);
            return module.default ?? module;
          } catch (err) {
            console.error(`Erro ao importar ${filePath}:`, err);
            return null;
          }
        }),
      );

      commandImports[subdir] = files.filter(Boolean);
    }),
  );

  cachedCommandImports = commandImports;

  // Pré-indexa todos os comandos para busca instantânea O(1)
  commandLookupCache.clear();
  for (const [type, commands] of Object.entries(commandImports)) {
    for (const cmd of commands) {
      if (cmd?.commands && Array.isArray(cmd.commands)) {
        for (const alias of cmd.commands) {
          const formattedAlias = formatCommand(alias);
          if (formattedAlias && !commandLookupCache.has(formattedAlias)) {
            commandLookupCache.set(formattedAlias, { type, command: cmd });
          }
        }
      }
    }
  }

  return commandImports;
}

export const onlyNumbers = (text) => (text ? String(text).replace(/[^0-9]/g, "") : "");

export function toUserLid(value) {
  return `${onlyNumbers(value)}@lid`;
}

export function toUserJid(value) {
  return `${onlyNumbers(value)}@s.whatsapp.net`;
}

export function getBuffer(url, options) {
  return new Promise((resolve, reject) => {
    axios({
      method: "get",
      url,
      headers: {
        DNT: 1,
        "Upgrade-Insecure-Request": 1,
        range: "bytes=0-",
      },
      ...options,
      responseType: "arraybuffer",
      proxy: options?.proxy || false,
    })
      .then((res) => {
        resolve(res.data);
      })
      .catch(reject);
  });
}

export function getRandomNumber(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function formatSecondsToMinutesAndSeconds(totalSeconds) {
  const safeSeconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;

  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function readMore() {
  const invisibleBreak = "\u200B".repeat(950);
  return invisibleBreak;
}

export function getRandomName(extension) {
  const fileName = `venoy_temp_${getRandomNumber(0, 999999)}`;

  if (!extension) {
    return fileName.toString();
  }

  return `${fileName}.${extension}`;
}

export function removeFileWithTimeout(filePath, timeout = 5000) {
  setTimeout(() => {
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch (error) {
      console.error("Erro ao remover arquivo:", error);
    }
  }, timeout);
}

export async function ajustAudioByBuffer(audioBuffer, isPtt = true) {
  return new Promise((resolve, reject) => {
    const tempPath = path.resolve(
      TEMP_DIR,
      getRandomName(isPtt ? "ogg" : "mp3"),
    );

    fs.writeFileSync(tempPath, audioBuffer);

    const outputPath = path.resolve(
      TEMP_DIR,
      getRandomName(isPtt ? "ogg" : "mp3"),
    );

    const command = isPtt
      ? `ffmpeg -v error -threads 2 -i "${tempPath}" -vn -c:a libopus -f ogg -b:a 48k -ac 1 -y "${outputPath}"`
      : `ffmpeg -v error -threads 2 -i "${tempPath}" -vn -c:a libmp3lame -f mp3 -ar 44100 -ac 2 -b:a 128k -y "${outputPath}"`;

    exec(command, (error) => {
      if (error) {
        console.error(error);
        reject(error);
        return;
      }

      try {
        const result = {
          oldAudioPath: tempPath,
          audioPath: outputPath,
          audioBuffer: fs.readFileSync(outputPath),
        };
        resolve(result);
      } catch (readError) {
        reject(readError);
      }
    });
  });
}

export async function getImageBuffer(url, options = {}) {
  try {
    const defaultOptions = {
      method: "GET",
      headers: {
        Accept: "image/*",
      },
    };

    const fetchOptions = { ...defaultOptions, ...options };

    const response = await fetch(url, fetchOptions);

    if (!response.ok) {
      throw new Error(
        `Falha ao obter imagem: ${response.status} ${response.statusText}`,
      );
    }

    const buffer = await response.arrayBuffer();

    return buffer;
  } catch (error) {
    errorLog(`Erro ao obter o buffer da imagem: ${error.message}`);
    throw error;
  }
}

export async function randomDelay() {
  const values = [1000, 2000, 3000];
  return await delay(values[getRandomNumber(0, values.length - 1)]);
}

export function isAtLeastMinutesInPast(timestamp, minimumMinutes = 5) {
  const currentTimestamp = Math.floor(Date.now() / 1000);

  const diffInSeconds = currentTimestamp - timestamp;

  const diffInMinutes = Math.floor(diffInSeconds / 60);

  return diffInMinutes >= minimumMinutes;
}

export function getLastTimestampCreds() {
  const credsJson = JSON.parse(
    fs.readFileSync(
      path.resolve(ASSETS_DIR, "auth", "baileys", "creds.json"),
      "utf-8",
    ),
  );

  return credsJson.lastAccountSyncTimestamp;
}

export function extractUserLid(data) {
  if (typeof data === "string") {
    try {
      const parsed = JSON.parse(data);

      if (parsed.id) {
        return parsed.id;
      }
    } catch (e) {
      return data;
    }
  }

  if (typeof data === "object" && data !== null) {
    if (data.id) {
      return data.id;
    }
  }

  return data;
}

export function hasDirectMedia(webMessage, context) {
  return (
    webMessage?.message?.[`${context}Message`] ||
    webMessage?.message?.viewOnceMessage?.message?.[`${context}Message`] ||
    webMessage?.message?.viewOnceMessageV2?.message?.[`${context}Message`]
  );
}

export const GROUP_PARTICIPANT_ADD = 27;
export const GROUP_PARTICIPANT_LEAVE = 32;
export const isAddOrLeave = [GROUP_PARTICIPANT_ADD, GROUP_PARTICIPANT_LEAVE];

/**
 * Verifica se um remoteJid corresponde ao chat restrito configurado.
 * Aceita JID completo de grupo, JID de usuário ou apenas o número de telefone.
 *
 * @param {string} remoteJid
 * @param {string} allowed
 * @returns {boolean}
 */
export function matchesOnlyChat(remoteJid, allowed) {
  if (!allowed) return true;
  const cleanAllowed = String(allowed).trim();
  if (!cleanAllowed) return true;
  if (remoteJid === cleanAllowed) return true;

  if (cleanAllowed.endsWith("@g.us") || cleanAllowed.endsWith("@s.whatsapp.net")) {
    return remoteJid === cleanAllowed;
  }

  const allowedDigits = cleanAllowed.replace(/\D/g, "");
  const remoteDigits = (remoteJid || "").split("@")[0].replace(/\D/g, "");
  if (allowedDigits && remoteDigits) {
    return (
      remoteDigits === allowedDigits ||
      remoteDigits.endsWith(allowedDigits) ||
      allowedDigits.endsWith(remoteDigits)
    );
  }

  return false;
}
