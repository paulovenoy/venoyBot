/**
 * Servidor HTTP Nativo do Painel Web do Venoy Bot.
 * Serve a interface web administrativa e os endpoints da API REST sem nenhuma dependência externa pesada.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { infoLog, successLog, warningLog } from "../utils/logger.js";
import { handleApiRequest, setActiveSocket } from "./api.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, "public");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".webp": "image/webp",
};

let serverInstance = null;
let currentPort = 3000;

/**
 * Inicia o servidor HTTP do Painel Web.
 *
 * @param {Object} options
 * @param {Object} [options.socket] Instância do Baileys
 * @param {number} [options.port] Porta desejada (padrão 3000)
 * @returns {Promise<{server: http.Server, port: number, url: string}>}
 */
export function startPanelServer({ socket = null, port = 3000 } = {}) {
  if (socket) {
    setActiveSocket(socket);
  }

  if (serverInstance) {
    return Promise.resolve({
      server: serverInstance,
      port: currentPort,
      url: `http://localhost:${currentPort}`,
    });
  }

  return new Promise((resolve, reject) => {
    const preferredPort = parseInt(process.env.PANEL_PORT || port || 3000, 10);

    const tryListen = (testPort) => {
      const server = http.createServer(async (req, res) => {
        try {
          const host = req.headers.host || `localhost:${testPort}`;
          const parsedUrl = new URL(req.url, `http://${host}`);

          // Rota da API REST
          if (parsedUrl.pathname.startsWith("/api/")) {
            await handleApiRequest(req, res, parsedUrl);
            return;
          }

          // Rota dedicada para Landing Page e Checkout VIP
          if (
            parsedUrl.pathname === "/vip" ||
            parsedUrl.pathname === "/vip/" ||
            parsedUrl.pathname === "/comprar" ||
            parsedUrl.pathname === "/checkout"
          ) {
            const vipFile = path.join(PUBLIC_DIR, "vip.html");
            if (fs.existsSync(vipFile)) {
              res.setHeader("Content-Type", "text/html; charset=utf-8");
              fs.createReadStream(vipFile).pipe(res);
              return;
            }
          }

          // Arquivos Estáticos da pasta public/
          let filePath = path.join(
            PUBLIC_DIR,
            parsedUrl.pathname === "/" ? "index.html" : parsedUrl.pathname
          );

          // Normalização e prevenção de path traversal
          filePath = path.normalize(filePath);
          if (!filePath.startsWith(PUBLIC_DIR)) {
            res.statusCode = 403;
            res.end("Acesso negado.");
            return;
          }

          if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
            const ext = path.extname(filePath).toLowerCase();
            const contentType = MIME_TYPES[ext] || "application/octet-stream";
            res.setHeader("Content-Type", contentType);
            fs.createReadStream(filePath).pipe(res);
            return;
          }

          // Fallback para SPA (Single Page Application)
          const indexFile = path.join(PUBLIC_DIR, "index.html");
          if (fs.existsSync(indexFile)) {
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            fs.createReadStream(indexFile).pipe(res);
            return;
          }

          res.statusCode = 404;
          res.end("Página não encontrada.");
        } catch (err) {
          res.statusCode = 500;
          res.end("Erro interno do servidor do painel.");
        }
      });

      server.on("error", (err) => {
        if (err.code === "EADDRINUSE") {
          warningLog(`[PAINEL WEB] Porta ${testPort} em uso. Tentando porta ${testPort + 1}...`);
          tryListen(testPort + 1);
        } else {
          reject(err);
        }
      });

      server.listen(testPort, "0.0.0.0", () => {
        serverInstance = server;
        currentPort = testPort;
        const panelUrl = `http://localhost:${testPort}`;
        successLog(`🖥️ [PAINEL WEB] Painel Administrativo ativo: \x1b[36m${panelUrl}\x1b[0m`);
        resolve({ server, port: testPort, url: panelUrl });
      });
    };

    tryListen(preferredPort);
  });
}

/**
 * Encerra o servidor do painel de forma limpa.
 */
export function stopPanelServer() {
  if (serverInstance) {
    serverInstance.close();
    serverInstance = null;
  }
}
