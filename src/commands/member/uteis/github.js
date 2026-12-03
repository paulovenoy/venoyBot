import axios from "axios";
import { PREFIX } from "../../../config.js";
import { InvalidParameterError } from "../../../errors/index.js";

export default {
  name: "github",
  description: "Consulta perfil de usuário ou repositório no GitHub.",
  commands: ["github", "gh", "gituser"],
  usage: `${PREFIX}github <usuario ou usuario/repositorio>`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ args, fullArgs, sendReact, sendReply, sendErrorReply }) => {
    const query = (fullArgs || args[0] || "").trim().replace(/^@/, "");
    if (!query) {
      throw new InvalidParameterError(`Informe um usuário ou repositório. Ex: \`${PREFIX}github torvalds\``);
    }

    await sendReact("🐙");

    try {
      const isRepo = query.includes("/");
      const url = isRepo
        ? `https://api.github.com/repos/${encodeURI(query)}`
        : `https://api.github.com/users/${encodeURIComponent(query)}`;

      const { data } = await axios.get(url, {
        timeout: 10000,
        headers: { "User-Agent": "Venoy-Bot/7.10" },
      });

      if (isRepo) {
        const msg =
          `🐙 *REPOSITÓRIO GITHUB*\n` +
          `━━━━━━━━━━━━━━━━━━━━━━━━\n` +
          `📦 *Nome:* ${data.full_name}\n` +
          `📝 *Descrição:* ${data.description || "Sem descrição"}\n` +
          `💻 *Linguagem:* ${data.language || "N/A"}\n` +
          `⭐ *Estrelas:* ${data.stargazers_count ?? 0} | 🍴 *Forks:* ${data.forks_count ?? 0}\n` +
          `🐛 *Issues abertas:* ${data.open_issues_count ?? 0}\n` +
          `🔗 *Link:* ${data.html_url}`;
        await sendReply(msg);
      } else {
        const msg =
          `🐙 *PERFIL GITHUB*\n` +
          `━━━━━━━━━━━━━━━━━━━━━━━━\n` +
          `👤 *Nome:* ${data.name || data.login} (@${data.login})\n` +
          `📝 *Bio:* ${data.bio || "Sem bio"}\n` +
          `📦 *Repositórios públicos:* ${data.public_repos ?? 0}\n` +
          `👥 *Seguidores:* ${data.followers ?? 0} | *Seguindo:* ${data.following ?? 0}\n` +
          `📍 *Local:* ${data.location || "Não informado"}\n` +
          `🔗 *Perfil:* ${data.html_url}`;
        await sendReply(msg);
      }
    } catch (err) {
      if (err?.response?.status === 404) {
        await sendErrorReply(`Usuário ou repositório "*${query}*" não encontrado no GitHub.`);
      } else {
        await sendErrorReply("Erro ao consultar o GitHub. Tente novamente em instantes.");
      }
    }
  },
};
