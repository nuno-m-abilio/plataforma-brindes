import { pool } from '../db.js';
import { config } from '../config.js';

// Simulação: grava o e-mail na tabela email_log (ENVIADO ou FALHA) e imprime no terminal.
// Com DEV_MAIL_FAIL=true todo envio falha, para demonstrar o botão "Reenviar".
// Devolve true se "enviou". Para usar SMTP real no futuro, troque só o miolo desta função.
export async function sendMail({ redemptionId = null, to, subject, body }) {
  const failed = config.devMailFail;
  await pool.query(
    'INSERT INTO email_log (redemption_id, to_email, subject, body, status) VALUES (?, ?, ?, ?, ?)',
    [redemptionId, to, subject, body, failed ? 'FALHA' : 'ENVIADO']
  );
  if (failed) {
    console.error(`[E-mail simulado] FALHA ao enviar para ${to}: ${subject}`);
    return false;
  }
  console.log(`[E-mail simulado] para ${to}: ${subject}`);
  return true;
}