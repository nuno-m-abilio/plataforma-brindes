import crypto from 'node:crypto';
import * as repo from './redemptions.repository.js';
import { withTransaction } from '../../db.js';
import { AppError } from '../../utils/errors.js';
import { parseId, toInt, validationError } from '../../utils/validation.js';
import { notifyStoreOfRedemption } from '../notifications/notifications.service.js';

// Regras de negócio do módulo redemptions. Não escreva SQL aqui (use o repository).

// Sem 0, O, 1 e I, para não confundir na hora de ler o código na loja
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;

const generateCode = () =>
  Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)]).join('');

const toAdminRow = (r) => ({ ...r, emailSent: Boolean(r.emailSent) });

// O código é único no banco; em caso (raríssimo) de colisão, sorteia outro.
async function insertWithUniqueCode(conn, data) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await repo.insertRedemption(conn, { ...data, code: generateCode() });
    } catch (err) {
      if (err?.code !== 'ER_DUP_ENTRY') throw err;
    }
  }
  throw new Error('Não foi possível gerar um código de retirada único.');
}

// ---------------------------------------------------------------
// Cliente
// ---------------------------------------------------------------

export async function createRedemption(customerId, rawRewardId) {
  const rewardId = toInt(rawRewardId);
  if (!Number.isInteger(rewardId) || rewardId <= 0) throw validationError('Brinde inválido.');

  const redemption = await withTransaction(async (conn) => {
    // Trava cliente e brinde até o commit: dois resgates simultâneos do último item
    // ou do mesmo saldo não passam juntos pela validação.
    const customer = await repo.lockCustomer(conn, customerId);
    if (!customer || !customer.active) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Sessão inválida. Entre novamente.');
    }

    const reward = await repo.lockReward(conn, rewardId);
    if (!reward || !reward.active || !reward.storeActive) {
      throw new AppError(404, 'REWARD_NOT_FOUND', 'Brinde não encontrado.');
    }
    if (reward.stock <= 0) {
      throw new AppError(400, 'OUT_OF_STOCK', 'Este brinde acabou de ficar sem estoque.');
    }
    if (customer.pointsBalance < reward.pointsCost) {
      throw new AppError(400, 'INSUFFICIENT_POINTS',
        `Faltam ${reward.pointsCost - customer.pointsBalance} pontos para este resgate.`);
    }

    // pointsCost é um snapshot: se o preço do brinde mudar depois, o histórico não muda
    const id = await insertWithUniqueCode(conn, {
      customerId, rewardId, storeId: reward.storeId, pointsCost: reward.pointsCost,
    });
    await repo.insertMovement(conn, {
      customerId, type: 'DEBIT_REDEMPTION', points: -reward.pointsCost, redemptionId: id,
    });
    await repo.addBalance(conn, customerId, -reward.pointsCost);
    await repo.addStock(conn, rewardId, -1);

    return repo.findById(id, conn);
  });

  // Depois do commit e sem lançar erro: falha no e-mail não desfaz o resgate
  await notifyStoreOfRedemption(redemption.id);
  return redemption;
}

export const listMine = (customerId) => repo.listByCustomer(customerId);

// ---------------------------------------------------------------
// Admin
// ---------------------------------------------------------------

const STATUSES = ['PENDENTE', 'RETIRADO', 'CANCELADO'];

export async function listAdmin(status) {
  if (status !== undefined && !STATUSES.includes(status)) {
    throw validationError('Status inválido.');
  }
  return (await repo.listAdmin(status)).map(toAdminRow);
}

export async function listByCustomerForAdmin(rawId) {
  const id = parseId(rawId, 'Cliente');
  if (!await repo.customerExists(id)) {
    throw new AppError(404, 'CUSTOMER_NOT_FOUND', 'Cliente não encontrado.');
  }
  return repo.listByCustomer(id);
}

export async function changeStatus(rawId, newStatus) {
  const id = parseId(rawId, 'Resgate');
  if (newStatus !== 'RETIRADO' && newStatus !== 'CANCELADO') {
    throw validationError('Status inválido. Use RETIRADO ou CANCELADO.');
  }

  await withTransaction(async (conn) => {
    const red = await repo.lockRedemption(conn, id);
    if (!red) throw new AppError(404, 'REDEMPTION_NOT_FOUND', 'Resgate não encontrado.');
    if (red.status !== 'PENDENTE') {
      throw new AppError(400, 'INVALID_STATUS_TRANSITION', 'Apenas resgates pendentes podem ser alterados.');
    }

    if (newStatus === 'CANCELADO') {
      // Mesma ordem de travas do resgate (cliente -> brinde)
      await repo.lockCustomer(conn, red.customerId);
      await repo.lockRewardRow(conn, red.rewardId);
      await repo.insertMovement(conn, {
        customerId: red.customerId, type: 'REFUND_REDEMPTION', points: red.pointsCost, redemptionId: red.id,
      });
      await repo.addBalance(conn, red.customerId, red.pointsCost);
      await repo.addStock(conn, red.rewardId, 1);
    }
    await repo.setStatus(conn, red.id, newStatus);
  });

  return toAdminRow(await repo.findAdminById(id));
}

export async function resendEmail(rawId) {
  const id = parseId(rawId, 'Resgate');
  const red = await repo.findById(id);
  if (!red) throw new AppError(404, 'REDEMPTION_NOT_FOUND', 'Resgate não encontrado.');
  if (red.status === 'CANCELADO') {
    throw new AppError(409, 'REDEMPTION_CANCELLED', 'Resgate cancelado: não há o que notificar à loja.');
  }
  if (!await notifyStoreOfRedemption(id)) {
    throw new AppError(502, 'EMAIL_FAILED', 'Não foi possível enviar o e-mail agora. Tente novamente.');
  }
  return { message: 'E-mail reenviado com sucesso.' };
}