import { PREFIX } from "../../../config.js";

/**
 * Fusos horários suportados por alias em português.
 * O comando também aceita qualquer IANA válido (ex: America/Sao_Paulo).
 */
const TIMEZONES = {
  "sao paulo": "America/Sao_Paulo",
  sp: "America/Sao_Paulo",
  brasilia: "America/Sao_Paulo",
  brasil: "America/Sao_Paulo",
  "rio de janeiro": "America/Sao_Paulo",
  "nova york": "America/New_York",
  "new york": "America/New_York",
  eua: "America/New_York",
  "los angeles": "America/Los_Angeles",
  londres: "Europe/London",
  paris: "Europe/Paris",
  toquio: "Asia/Tokyo",
  tokyo: "Asia/Tokyo",
  sidney: "Australia/Sydney",
  sydney: "Australia/Sydney",
  lisboa: "Europe/Lisbon",
  portugal: "Europe/Lisbon",
  "hora de brasilia": "America/Sao_Paulo",
};

const DEFAULT_ZONES = [
  ["🇧🇷 São Paulo", "America/Sao_Paulo"],
  ["🇺🇸 Nova York", "America/New_York"],
  ["🇬🇧 Londres", "Europe/London"],
  ["🇵🇹 Lisboa", "Europe/Lisbon"],
  ["🇯🇵 Tóquio", "Asia/Tokyo"],
];

/**
 * Resolve o fuso a partir do argumento do usuário.
 *
 * @param {string} query
 * @returns {string | null}
 */
export function resolveTimezone(query) {
  const raw = String(query || "").trim().toLowerCase();
  if (!raw) return null;

  if (TIMEZONES[raw]) return TIMEZONES[raw];

  // IANA direto (ex: America/Sao_Paulo, Europe/Paris, America/New York):
  // monta a forma canônica com maiúsculas por segmento antes de validar.
  const candidate = raw
    .split("/")
    .map((seg) =>
      seg
        .split(/[\s_]+/)
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join("_"),
    )
    .join("/");

  const hasSeparator = /[\s_/]/.test(raw);
  const order = hasSeparator
    ? [candidate, raw.replace(/\s+/g, "_"), raw]
    : [raw];

  for (const tz of order) {
    try {
      new Intl.DateTimeFormat("pt-BR", { timeZone: tz });
      return tz;
    } catch {}
  }

  return null;
}

/**
 * Formata a hora atual de um fuso.
 *
 * @param {string} timeZone
 * @returns {{ date: string, time: string, weekday: string, offset: string }}
 */
export function formatZoneTime(timeZone) {
  const now = new Date();
  const dateFmt = new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  const timeFmt = new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const weekFmt = new Intl.DateTimeFormat("pt-BR", { timeZone, weekday: "long" });
  const offsetFmt = new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    timeZoneName: "shortOffset",
  });

  const offsetPart = offsetFmt.formatToParts(now).find((p) => p.type === "timeZoneName");

  return {
    date: dateFmt.format(now),
    time: timeFmt.format(now),
    weekday: weekFmt.format(now),
    offset: offsetPart ? offsetPart.value : "",
  };
}

export default {
  name: "hora",
  description: "Hora atual em qualquer fuso horário do mundo.",
  commands: ["hora", "relogio", "fuso"],
  usage: `${PREFIX}hora [cidade/fuso] (Ex: ${PREFIX}hora nova york)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, sendReply, sendWarningReply, sendReact }) => {
    await sendReact("🕐");

    const query = (fullArgs || "").trim();

    if (!query) {
      const lines = DEFAULT_ZONES.map(([label, tz]) => {
        const t = formatZoneTime(tz);
        return `• *${label}:* ${t.time} (${t.offset})`;
      }).join("\n");

      await sendReply(`🕐 *HORA AO VIVO*\n\n${lines}\n\n💡 Use \`${PREFIX}hora <cidade>\` para outro fuso.`);
      return;
    }

    const timeZone = resolveTimezone(query);
    if (!timeZone) {
      await sendWarningReply(
        `Fuso não reconhecido!\n\n👉 *Exemplos:* \`${PREFIX}hora nova york\`, \`${PREFIX}hora lisboa\`, \`${PREFIX}hora America/Tokyo\``,
      );
      return;
    }

    const t = formatZoneTime(timeZone);
    await sendReply(
      `🕐 *HORA — ${query.toUpperCase()}*\n\n` +
        `• *Hora:* ${t.time}\n` +
        `• *Data:* ${t.date}\n` +
        `• *Dia:* ${t.weekday}\n` +
        `• *UTC:* ${t.offset}\n` +
        `• *Fuso:* \`${timeZone}\``,
    );
  },
};
