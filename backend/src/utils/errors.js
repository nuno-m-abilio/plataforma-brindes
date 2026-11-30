// Erro de negócio com status HTTP e código legível pelo front.
export class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
