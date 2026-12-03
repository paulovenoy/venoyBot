import { PREFIX } from "../../../config.js";
import { onlyNumbers } from "../../../utils/index.js";

/**
 * Busca um CEP na BrasilAPI (gratuita, sem chave).
 *
 * @param {string} rawCep CEP com ou sem formatação
 * @returns {Promise<{ cep: string, street: string, neighborhood: string, city: string, state: string }>}
 */
export async function lookupCep(rawCep) {
  const digits = onlyNumbers(rawCep);
  if (!digits || digits.length !== 8) {
    throw new Error("INVALID_CEP");
  }

  const response = await fetch(`https://brasilapi.com.br/api/cep/v2/${digits}`, {
    signal: AbortSignal.timeout(12000),
  });

  if (response.status === 404) {
    throw new Error("NOT_FOUND");
  }
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const data = await response.json();
  return {
    cep: data.cep || digits,
    street: data.street || "—",
    neighborhood: data.neighborhood || "—",
    city: data.city || "—",
    state: data.state || "—",
  };
}

export default {
  name: "cep",
  description: "Consulta endereço completo a partir de um CEP.",
  commands: ["cep", "endereco"],
  usage: `${PREFIX}cep <numero> (Ex: ${PREFIX}cep 01310-100)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, sendReply, sendWarningReply, sendReact }) => {
    const raw = (fullArgs || "").trim();
    if (!raw) {
      await sendWarningReply(
        `Informe o número do CEP!\n\n👉 *Uso:* \`${PREFIX}cep 01310-100\``,
      );
      return;
    }

    await sendReact("📍");

    try {
      const address = await lookupCep(raw);

      await sendReply(
        `📍 *ENDEREÇO ENCONTRADO*\n\n` +
          `• *CEP:* ${address.cep}\n` +
          `• *Logradouro:* ${address.street}\n` +
          `• *Bairro:* ${address.neighborhood}\n` +
          `• *Cidade:* ${address.city} - ${address.state}`,
      );
    } catch (error) {
      if (error.message === "INVALID_CEP") {
        await sendWarningReply(
          `CEP inválido! Envie 8 dígitos.\n\n👉 *Exemplo:* \`${PREFIX}cep 01310-100\``,
        );
        return;
      }
      if (error.message === "NOT_FOUND") {
        await sendReply(`❌ CEP *${raw}* não encontrado na base.`);
        return;
      }
      await sendReply("❌ O serviço de CEP está indisponível no momento. Tente novamente em instantes.");
    }
  },
};
