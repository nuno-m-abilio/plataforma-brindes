import * as repo from './rewards.repository.js';
import { withTransaction } from '../../db.js';
import { AppError } from '../../utils/errors.js';
import { parseId, toInt, validationError } from '../../utils/validation.js';

// Regras de negócio do módulo rewards. Não escreva SQL aqui (use o repository).

const MAX_NUMBER = 1_000_000;

const toReward = (r) => ({
  id: r.id,
  name: r.name,
  description: r.description ?? '',
  imageUrl: r.imageUrl ?? null,
  pointsCost: r.pointsCost,
  stock: r.stock,
  storeId: r.storeId,
  storeName: r.storeName,
  active: Boolean(r.active),
});

// Valida o corpo do POST/PUT. currentStoreId: loja atual do brinde (na edição),
// para permitir salvar um brinde de loja já inativa sem trocar de loja.
async function validate(body = {}, currentStoreId = null) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) throw validationError('Informe o nome do brinde.');
  if (name.length > 120) throw validationError('O nome do brinde pode ter no máximo 120 caracteres.');

  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (description.length > 1000) throw validationError('A descrição pode ter no máximo 1000 caracteres.');

  const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';
  if (imageUrl && (imageUrl.length > 500 || !/^https?:\/\/\S+$/i.test(imageUrl))) {
    throw validationError('A imagem deve ser um link http:// ou https:// de até 500 caracteres.');
  }

  const pointsCost = toInt(body.pointsCost);
  if (!Number.isInteger(pointsCost) || pointsCost <= 0 || pointsCost > MAX_NUMBER) {
    throw validationError('O custo em pontos deve ser um número inteiro maior que zero.');
  }

  const stock = toInt(body.stock);
  if (!Number.isInteger(stock) || stock < 0 || stock > MAX_NUMBER) {
    throw validationError('O estoque deve ser um número inteiro de 0 ou mais.');
  }

  const storeId = toInt(body.storeId);
  if (!Number.isInteger(storeId) || storeId <= 0) throw validationError('Selecione a loja responsável.');
  const store = await repo.findStore(storeId);
  if (!store) throw validationError('Loja inválida.');
  if (!store.active && storeId !== currentStoreId) {
    throw validationError('A loja selecionada está inativa.');
  }

  return { storeId, name, description: description || null, imageUrl: imageUrl || null, pointsCost, stock };
}

async function getOrFail(rawId) {
  const id = parseId(rawId, 'Brinde');
  const reward = await repo.findById(id);
  if (!reward) throw new AppError(404, 'REWARD_NOT_FOUND', 'Brinde não encontrado.');
  return reward;
}

export async function listShowcase() {
  return (await repo.listShowcase()).map(toReward);
}

export async function listAll() {
  return (await repo.listAll()).map(toReward);
}

export async function createReward(body) {
  const id = await repo.insert(await validate(body));
  return toReward(await repo.findById(id));
}

export async function updateReward(rawId, body) {
  const current = await getOrFail(rawId);
  await repo.update(current.id, await validate(body, current.storeId));
  return toReward(await repo.findById(current.id));
}

export async function setRewardActive(rawId, active) {
  if (typeof active !== 'boolean') throw validationError('Informe "active" como verdadeiro ou falso.');
  const reward = await getOrFail(rawId);
  await repo.setActive(reward.id, active);
  return toReward(await repo.findById(reward.id));
}

// Exclusão lógica: o brinde some das listas, mas os resgates antigos continuam apontando para ele.
export async function deleteReward(rawId) {
  const id = parseId(rawId, 'Brinde');
  await withTransaction(async (conn) => {
    // O lock é o mesmo que o resgate usa, então não dá para excluir no meio de um resgate
    if (!await repo.lockById(conn, id)) {
      throw new AppError(404, 'REWARD_NOT_FOUND', 'Brinde não encontrado.');
    }
    if (await repo.countPendingRedemptions(conn, id) > 0) {
      throw new AppError(409, 'REWARD_HAS_PENDING_REDEMPTIONS',
        'Este brinde possui resgates pendentes de retirada e não pode ser excluído. Conclua os resgates ou use "Ocultar".');
    }
    await repo.softDelete(conn, id);
  });
  return { message: 'Brinde excluído.' };
}