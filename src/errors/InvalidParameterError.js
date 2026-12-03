/**
 * Classe de erro customizada para
 * parâmetros inválidos.
 *
 * @author Paulo Venoy / Venoy Studio
 */
export default class InvalidParameterError extends Error {
  constructor(message) {
    super(message);
    this.name = "InvalidParameterError";
  }
}
