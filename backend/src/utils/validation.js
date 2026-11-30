import { AppError } from './errors.js';

export const validationError = (message) => new AppError(400, 'VALIDATION_ERROR', message);

// Converte "7" ou 7 em número inteiro positivo, qualquer outra coisa vira erro 400.
export function parseId(raw, label = 'Registro') {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw validationError(`${label} inválido.`);
  return id;
}

// Aceita só número ou texto numérico (null, vazio, true e afins viram NaN).
export function toInt(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return NaN;
  if (String(value).trim() === '') return NaN;
  return Number(value);
}