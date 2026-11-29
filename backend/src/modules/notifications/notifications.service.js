import * as repo from './notifications.repository.js';
import { sendMail } from '../../providers/mailer.js';

// Regras de negócio do módulo notifications. Não escreva SQL aqui (use o repository).

// Avisa a loja do brinde sobre um resgate. Nunca lança erro: devolve true/false,
// porque uma falha no e-mail não pode desfazer o resgate (chamar depois do commit).
export async function notifyStoreOfRedemption(redemptionId) {
  try {
    const r = await repo.findRedemptionForEmail(redemptionId);
    if (!r) return false;

    const body = [
      `Olá, equipe da ${r.storeName}!`,
      '',
      'Um cliente resgatou um brinde para retirada na sua loja.',
      '',
      `Código de retirada: ${r.code}`,
      `Brinde: ${r.rewardName} (${r.pointsCost} pontos)`,
      `Cliente: ${r.customerName}`,
      `Telefone: ${r.customerPhone}`,
      `Data do resgate: ${new Date(r.createdAt).toLocaleString('pt-BR')}`,
      '',
      'Confira o código apresentado pelo cliente antes de entregar o brinde e marque o resgate como "Retirado" no painel.',
    ].join('\n');

    return await sendMail({
      redemptionId: r.id,
      to: r.storeEmail,
      subject: `Novo resgate ${r.code} - ${r.rewardName}`,
      body,
    });
  } catch (err) {
    console.error('[E-mail] Falha ao notificar a loja:', err);
    return false;
  }
}