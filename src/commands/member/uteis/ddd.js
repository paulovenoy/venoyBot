import { PREFIX } from "../../../config.js";
import { onlyNumbers } from "../../../utils/index.js";

const DDD_DATABASE = {
  11: { state: "São Paulo (Capital e Região Metropolitana)", region: "Sudeste" },
  12: { state: "São Paulo (Vale do Paraíba e Litoral Norte)", region: "Sudeste" },
  13: { state: "São Paulo (Baixada Santista e Litoral Sul)", region: "Sudeste" },
  14: { state: "São Paulo (Bauru, Marília, Jaú, Botucatu)", region: "Sudeste" },
  15: { state: "São Paulo (Sorocaba e Itapetininga)", region: "Sudeste" },
  16: { state: "São Paulo (Ribeirão Preto, Franca, Araraquara)", region: "Sudeste" },
  17: { state: "São Paulo (São José do Rio Preto, Barretos)", region: "Sudeste" },
  18: { state: "São Paulo (Presidente Prudente, Araçatuba)", region: "Sudeste" },
  19: { state: "São Paulo (Campinas, Piracicaba, Limeira)", region: "Sudeste" },

  21: { state: "Rio de Janeiro (Capital e Região Metropolitana)", region: "Sudeste" },
  22: { state: "Rio de Janeiro (Cabo Frio, Campos, Macaé, Região dos Lagos)", region: "Sudeste" },
  24: { state: "Rio de Janeiro (Petrópolis, Volta Redonda, Angra dos Reis)", region: "Sudeste" },
  27: { state: "Espírito Santo (Vitória e Região Metropolitana)", region: "Sudeste" },
  28: { state: "Espírito Santo (Cachoeiro de Itapemirim e Sul)", region: "Sudeste" },

  31: { state: "Minas Gerais (Belo Horizonte e Região Metropolitana)", region: "Sudeste" },
  32: { state: "Minas Gerais (Juiz de Fora e Zona da Mata)", region: "Sudeste" },
  33: { state: "Minas Gerais (Governador Valadares, Teófilo Otoni)", region: "Sudeste" },
  34: { state: "Minas Gerais (Uberlândia, Uberaba e Triângulo Mineiro)", region: "Sudeste" },
  35: { state: "Minas Gerais (Poços de Caldas, Varginha e Sul)", region: "Sudeste" },
  37: { state: "Minas Gerais (Divinópolis e Centro-Oeste)", region: "Sudeste" },
  38: { state: "Minas Gerais (Montes Claros e Norte)", region: "Sudeste" },

  41: { state: "Paraná (Curitiba e Região Metropolitana)", region: "Sul" },
  42: { state: "Paraná (Ponta Grossa, Guarapuava)", region: "Sul" },
  43: { state: "Paraná (Londrina, Apucarana)", region: "Sul" },
  44: { state: "Paraná (Maringá, Campo Mourão)", region: "Sul" },
  45: { state: "Paraná (Foz do Iguaçu, Cascavel)", region: "Sul" },
  46: { state: "Paraná (Francisco Beltrão, Pato Branco)", region: "Sul" },
  47: { state: "Santa Catarina (Joinville, Blumenau, Balneário Camboriú)", region: "Sul" },
  48: { state: "Santa Catarina (Florianópolis e Criciúma)", region: "Sul" },
  49: { state: "Santa Catarina (Chapecó, Lages, Oeste)", region: "Sul" },

  51: { state: "Rio Grande do Sul (Porto Alegre e Região Metropolitana)", region: "Sul" },
  53: { state: "Rio Grande do Sul (Pelotas, Rio Grande)", region: "Sul" },
  54: { state: "Rio Grande do Sul (Caxias do Sul, Serra Gaúcha)", region: "Sul" },
  55: { state: "Rio Grande do Sul (Santa Maria, Uruguaiana, Passo Fundo)", region: "Sul" },

  61: { state: "Distrito Federal (Brasília) e Goiás (Entorno)", region: "Centro-Oeste" },
  62: { state: "Goiás (Goiânia e Região Metropolitana)", region: "Centro-Oeste" },
  64: { state: "Goiás (Rio Verde, Itumbiara, Caldas Novas)", region: "Centro-Oeste" },
  65: { state: "Mato Grosso (Cuiabá e Região Metropolitana)", region: "Centro-Oeste" },
  66: { state: "Mato Grosso (Rondonópolis, Sinop)", region: "Centro-Oeste" },
  67: { state: "Mato Grosso do Sul (Todo o Estado - Campo Grande)", region: "Centro-Oeste" },
  68: { state: "Acre (Todo o Estado - Rio Branco)", region: "Norte" },
  69: { state: "Rondônia (Todo o Estado - Porto Velho)", region: "Norte" },

  71: { state: "Bahia (Salvador e Região Metropolitana)", region: "Nordeste" },
  73: { state: "Bahia (Ilhéus, Itabuna, Porto Seguro)", region: "Nordeste" },
  74: { state: "Bahia (Juazeiro, Irecê)", region: "Nordeste" },
  75: { state: "Bahia (Feira de Santana, Alagoinhas)", region: "Nordeste" },
  77: { state: "Bahia (Vitória da Conquista, Barreiras)", region: "Nordeste" },
  79: { state: "Sergipe (Todo o Estado - Aracaju)", region: "Nordeste" },

  81: { state: "Pernambuco (Recife e Região Metropolitana)", region: "Nordeste" },
  82: { state: "Alagoas (Todo o Estado - Maceió)", region: "Nordeste" },
  83: { state: "Paraíba (Todo o Estado - João Pessoa, Campina Grande)", region: "Nordeste" },
  84: { state: "Rio Grande do Norte (Todo o Estado - Natal, Mossoró)", region: "Nordeste" },
  85: { state: "Ceará (Fortaleza e Região Metropolitana)", region: "Nordeste" },
  86: { state: "Piauí (Teresina, Parnaíba)", region: "Nordeste" },
  87: { state: "Pernambuco (Petrolina, Caruaru, Sertão)", region: "Nordeste" },
  88: { state: "Ceará (Juazeiro do Norte, Sobral)", region: "Nordeste" },
  89: { state: "Piauí (Picos, Floriano)", region: "Nordeste" },

  91: { state: "Pará (Belém e Região Metropolitana)", region: "Norte" },
  92: { state: "Amazonas (Manaus e Região Metropolitana)", region: "Norte" },
  93: { state: "Pará (Santarém, Altamira)", region: "Norte" },
  94: { state: "Pará (Marabá, Parauapebas)", region: "Norte" },
  95: { state: "Roraima (Todo o Estado - Boa Vista)", region: "Norte" },
  96: { state: "Amapá (Todo o Estado - Macapá)", region: "Norte" },
  97: { state: "Amazonas (Interior do Estado)", region: "Norte" },
  98: { state: "Maranhão (São Luís e Região Metropolitana)", region: "Nordeste" },
  99: { state: "Maranhão (Imperatriz, Caxias)", region: "Nordeste" },
};

export default {
  name: "ddd",
  description: "Consulta a cidade, estado e região de qualquer DDD brasileiro.",
  commands: ["ddd", "regiao"],
  usage: `${PREFIX}ddd <número> (Ex: ${PREFIX}ddd 21)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, sendReply, sendWarningReply, sendReact }) => {
    const ddd = onlyNumbers(fullArgs || "").slice(0, 2);
    if (!ddd || ddd.length < 2) {
      await sendWarningReply(`Informe os 2 dígitos do DDD!\n\n👉 *Exemplo:* \`${PREFIX}ddd 21\` ou \`${PREFIX}ddd 11\``);
      return;
    }

    const info = DDD_DATABASE[Number(ddd)];
    if (!info) {
      await sendReply(`❌ O DDD **${ddd}** não é um código telefônico válido no Brasil.`);
      return;
    }

    await sendReact("📍");
    await sendReply(
      `📍 *CONSULTA DE DDD (${ddd})*\n\n` +
      `📌 *Estado / Localidade:* ${info.state}\n` +
      `🌎 *Região:* ${info.region}\n` +
      `🇧🇷 *País:* Brasil (+55)`
    );
  },
};
