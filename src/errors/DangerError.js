/**
 * Classe de erro customizada para
 * erros críticos.
 *
 * @author Paulo Venoy / Venoy Studio
 */
export default class DangerError extends Error {
  constructor(message) {
    super(message);
    this.name = "DangerError";
  }
}
