import * as repo from './stores.repository.js';
import { AppError } from '../../utils/errors.js';
import { parseId, validationError } from '../../utils/validation.js';

// Regras de negócio do módulo stores. Não escreva SQL aqui (use o repository).

const EMAIL_RE = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;

const toStore = (s) => ({
  id: s.id,
  name: s.name,
  city: s.city ?? '',
  email: s.email,
  active: Boolean(s.active),
});

function validate(body = {}) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) throw validationError('Informe o nome da loja.');
  if (name.length > 120) throw validationError('O nome da loja pode ter no máximo 120 caracteres.');

  const city = typeof body.city === 'string' ? body.city.trim() : '';
  if (city.length > 80) throw validationError('A cidade pode ter no máximo 80 caracteres.');

  const emails = String(body.email ?? '').split(',').map((e) => e.trim()).filter(Boolean);
  if (!emails.length || !emails.every((e) => EMAIL_RE.test(e))) {
    throw validationError('Informe ao menos um e-mail institucional válido.');
  }
  const email = emails.join(', ');
  if (email.length > 500) throw validationError('A lista de e-mails é longa demais (máx. 500 caracteres).');

  return { name, city: city || null, email };
}

async function getOrFail(rawId) {
  const id = parseId(rawId, 'Loja');
  const store = await repo.findById(id);
  if (!store) throw new AppError(404, 'STORE_NOT_FOUND', 'Loja não encontrada.');
  return store;
}

// Lista enxuta, usada nos seletores do painel (só lojas ativas)
export async function listActive() {
  return (await repo.listActive()).map((s) => ({ id: s.id, name: s.name, city: s.city ?? '' }));
}

export async function listAll() {
  return (await repo.listAll()).map(toStore);
}

export async function createStore(body) {
  const id = await repo.insert(validate(body));
  return toStore(await repo.findById(id));
}

export async function updateStore(rawId, body) {
  const store = await getOrFail(rawId);
  await repo.update(store.id, validate(body));
  return toStore(await repo.findById(store.id));
}

export async function setStoreActive(rawId, active) {
  if (typeof active !== 'boolean') throw validationError('Informe "active" como verdadeiro ou falso.');
  const store = await getOrFail(rawId);
  await repo.setActive(store.id, active);
  return toStore(await repo.findById(store.id));
}