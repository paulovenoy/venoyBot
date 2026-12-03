/**
 * Classe de erro customizada para
 * avisos.
 *
 * @author Paulo Venoy / Venoy Studio
 */
export default class WarningError extends Error {
  constructor(message) {
    super(message);
    this.name = "WarningError";
  }
}
