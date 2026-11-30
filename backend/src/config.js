// Arquivo config.js

import 'dotenv/config';

for (const key of ['DB_USER', 'DB_NAME', 'JWT_SECRET']) {
  if (!process.env[key]) {
    console.error(`Variável ${key} ausente no backend/.env`);
    process.exit(1);
  }
}

export const config = {
  port: Number(process.env.PORT) || 3000,
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME,
  },
  jwtSecret: process.env.JWT_SECRET,
  devShowOtp: process.env.DEV_SHOW_OTP === 'true',
  devMailFail: process.env.DEV_MAIL_FAIL === 'true',
  // Regras de negócio
  rules: {
    brlPerPoint: 100,        // 1 ponto a cada R$ 100,00
    otpTtlMinutes: 5,
    otpMaxAttempts: 3,
    otpRequestLimit: 3,          // pedidos de código por telefone...
    otpRequestWindowMinutes: 10, // dentro desta janela
    smsRechargeBatch: 1000,      // cada recarga soma este número de disparos
    adminLoginMaxFailures: 5,    // erros de senha seguidos antes de bloquear
    adminLoginBlockMinutes: 15,  // por este tempo
    jwtExpiresIn: '2h',
    pickupDeadlineDays: 30,
    // RN03/RF47: compras anteriores a esta data não pontuam (setembro, ver P05). AAAA-MM-DD.
    programStartDate: process.env.PROGRAM_START_DATE || '2026-09-01',
    csvMaxBytes: 2 * 1024 * 1024, // tamanho máximo do CSV
    csvMaxRows: 5000,             // linhas de dados por arquivo
    historyLimit: 200,            // movimentações no extrato
    importHistoryLimit: 100,      // lotes no histórico de importações
  },
};
