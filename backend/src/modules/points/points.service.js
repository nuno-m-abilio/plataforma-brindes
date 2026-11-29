import crypto from 'node:crypto';
import { parse } from 'csv-parse/sync';
import * as repo from './points.repository.js';
import { withTransaction } from '../../db.js';
import { config } from '../../config.js';
import { AppError } from '../../utils/errors.js';

// Regras de negócio do módulo points. Não escreva SQL aqui (use o repository).

const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');

// ---------------------------------------------------------------
// Perfil, extrato e clientes
// ---------------------------------------------------------------

export async function getProfile(customerId) {
  const c = await repo.findCustomerById(customerId);
  if (!c || !c.active) {
    // 401 faz o front limpar a sessão e voltar ao login
    throw new AppError(401, 'UNAUTHENTICATED', 'Sessão inválida. Entre novamente.');
  }
  return { id: c.id, name: c.name, phone: c.phone, pointsBalance: c.pointsBalance, updatedAt: c.updatedAt };
}

export const getMyHistory = (customerId) =>
  repo.listMovements(customerId, config.rules.historyLimit);

export const listCustomers = () => repo.listCustomers();

export async function getCustomerHistory(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Cliente inválido.');
  }
  if (!await repo.findCustomerById(id)) {
    throw new AppError(404, 'CUSTOMER_NOT_FOUND', 'Cliente não encontrado.');
  }
  return repo.listMovements(id, config.rules.historyLimit);
}

export const listImports = () => repo.listBatches(config.rules.importHistoryLimit);

// ---------------------------------------------------------------
// Leitura e validação do CSV (funções puras, sem banco)
// ---------------------------------------------------------------

const REQUIRED_COLUMNS = ['id_transacao', 'telefone', 'valor', 'data'];
const MAX_CENTS = 9_999_999_999; // R$ 99.999.999,99 (limite do DECIMAL(10,2))

const normalizeHeader = (h) =>
  String(h ?? '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Excel em português salva com ";" e o cabeçalho decide qual separador usar.
function detectDelimiter(text) {
  const firstLine = text.split(/\r?\n/, 1)[0];
  const semicolons = (firstLine.match(/;/g) ?? []).length;
  const commas = (firstLine.match(/,/g) ?? []).length;
  return semicolons > commas ? ';' : ',';
}

// Um separador seguido de 1-2 dígitos é decimal; seguido de exatamente 3 dígitos é milhar.
// Aceita: 250  250.5  250,50  1.250  1.250,50  1,250.50  R$ 250,00
const MONEY_FORMATS = [
  /^(\d+)(?:[.,](\d{1,2}))?$/,
  /^(\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/,
  /^(\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/,
];

// Trabalha em centavos (inteiros) para evitar erro de ponto flutuante.
function parseCents(raw) {
  const s = String(raw ?? '').replace(/R\$/gi, '').replace(/\s/g, '');
  for (const re of MONEY_FORMATS) {
    const m = s.match(re);
    if (m) {
      const cents = Number(m[1].replace(/[.,]/g, '')) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
      return Number.isSafeInteger(cents) && cents <= MAX_CENTS ? cents : null;
    }
  }
  return null;
}

// Aceita AAAA-MM-DD e DD/MM/AAAA; rejeita datas que não existem (31/02).
function parseDate(raw) {
  const s = String(raw ?? '').trim();
  let y, m, d;
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (iso) [, y, m, d] = iso;
  else if (br) [, d, m, y] = br;
  else return null;
  const dt = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  const ok = dt.getUTCFullYear() === Number(y)
    && dt.getUTCMonth() === Number(m) - 1
    && dt.getUTCDate() === Number(d);
  return ok ? `${y}-${m}-${d}` : null;
}

// Telefone com 10 ou 11 dígitos (DDD + número) ganha o DDI 55.
function normalizeCsvPhone(raw) {
  let digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  return /^[0-9]{10,15}$/.test(digits) ? digits : null;
}

// Nomes de arquivo podem chegar em latin1; só converte se o resultado for UTF-8 válido.
function fixFileName(name) {
  const converted = Buffer.from(name, 'latin1').toString('utf8');
  return (converted.includes('\uFFFD') ? name : converted).slice(0, 255);
}

function validateRow(record) {
  const externalId = String(record.id_transacao ?? '').trim();
  if (!externalId) return { error: 'ID da transação ausente' };
  if (externalId.length > 80) return { error: 'ID da transação muito longo (máx. 80 caracteres)' };

  const phone = normalizeCsvPhone(record.telefone);
  if (!phone) return { error: 'Telefone inválido' };

  const cents = parseCents(record.valor);
  if (cents === null) return { error: 'Valor numérico inválido' };

  const purchaseDate = parseDate(record.data);
  if (!purchaseDate) return { error: 'Data inválida (use AAAA-MM-DD ou DD/MM/AAAA)' };

  const name = String(record.nome ?? '').trim().slice(0, 120) || `Cliente ${phone}`;

  return {
    row: {
      externalId,
      phone,
      name,
      purchaseDate,
      amount: (cents / 100).toFixed(2),
      // FLOOR(valor / 100) por linha. Compra abaixo de R$ 100 = 0 pontos.
      points: Math.floor(cents / (config.rules.brlPerPoint * 100)),
    },
  };
}

// Devolve { total, valid, errors }. O número da linha segue a planilha (cabeçalho = linha 1).
function readRows(buffer) {
  const utf8 = buffer.toString('utf8');
  // CSV salvo como "ANSI" no Excel não é UTF-8 válido: cai para latin1.
  const text = (utf8.includes('\uFFFD') ? buffer.toString('latin1') : utf8).replace(/^\uFEFF/, '');

  let header = [];
  let records;
  try {
    records = parse(text, {
      columns: (h) => (header = h.map((v, i) => normalizeHeader(v) || `coluna_${i}`)),
      delimiter: detectDelimiter(text),
      skip_empty_lines: true,
      relax_column_count: true,
      trim: true,
      info: true,
    });
  } catch {
    throw new AppError(400, 'INVALID_CSV', 'Não foi possível ler o arquivo. Confira se é um CSV válido.');
  }

  if (!REQUIRED_COLUMNS.every((c) => header.includes(c))) {
    throw new AppError(400, 'INVALID_CSV',
      'Cabeçalho fora do padrão. Use: id_transacao, telefone, valor, data (opcional: nome).');
  }
  if (records.length === 0) {
    throw new AppError(400, 'INVALID_CSV', 'O arquivo não tem linhas de dados.');
  }
  if (records.length > config.rules.csvMaxRows) {
    throw new AppError(400, 'INVALID_CSV',
      `O arquivo tem mais de ${config.rules.csvMaxRows} linhas. Divida em arquivos menores.`);
  }

  const valid = [];
  const errors = [];
  for (const { record, info } of records) {
    const result = validateRow(record);
    if (result.error) errors.push({ line: info.lines, reason: result.error });
    else valid.push({ ...result.row, line: info.lines });
  }
  return { total: records.length, valid, errors };
}

// ---------------------------------------------------------------
// Importação de pontos
// ---------------------------------------------------------------

export async function importPoints(adminId, { storeId: rawStoreId, file }) {
  const storeId = Number(rawStoreId);
  const store = Number.isInteger(storeId) && storeId > 0 && await repo.findStoreById(storeId);
  if (!store || !store.active) {
    throw new AppError(400, 'INVALID_STORE', 'Selecione uma loja de origem válida.');
  }
  if (!file?.buffer?.length) {
    throw new AppError(400, 'INVALID_CSV', 'Selecione um arquivo CSV válido.');
  }

  const fileHash = sha256(file.buffer);
  const duplicate = () => new AppError(409, 'DUPLICATE_FILE', 'Este arquivo CSV já foi importado anteriormente.');
  if (await repo.findBatchByHash(fileHash)) throw duplicate();

  const fileName = fixFileName(file.originalname || 'arquivo.csv');
  const { total, valid, errors } = readRows(file.buffer);

  try {
    return await withTransaction(async (conn) => {
      const customers = await repo.findCustomersByPhones(conn, [...new Set(valid.map((r) => r.phone))]);
      const known = await repo.findExistingExternalIds(conn, storeId, valid.map((r) => r.externalId));

      // Segunda triagem (precisa do banco): ID repetido, transação já importada, cliente inativo
      const seen = new Set();
      const accepted = [];
      for (const row of valid) {
        const key = row.externalId.toLowerCase();
        const customer = customers.get(row.phone);
        let reason = null;
        if (seen.has(key)) reason = 'ID de transação repetido no arquivo';
        else if (known.has(key)) reason = 'Transação já importada anteriormente';
        else if (customer && !customer.active) reason = 'Cliente inativo';
        seen.add(key);
        if (reason) errors.push({ line: row.line, reason });
        else accepted.push(row);
      }
      errors.sort((a, b) => a.line - b.line);

      const report = {
        total,
        accepted: accepted.length,
        rejected: errors.length,
        errors,
        pointsGranted: 0,
        customersCreated: 0,
      };

      // Nada aproveitável: não registra o lote, então o arquivo corrigido pode ser reenviado.
      if (accepted.length === 0) return report;

      const batchId = await repo.insertBatch(conn, {
        adminId, storeId, fileName, fileHash, total,
        accepted: report.accepted, rejected: report.rejected,
      });

      const movements = [];
      const deltas = new Map(); // customerId -> pontos a somar no saldo
      for (const row of accepted) {
        let customer = customers.get(row.phone);
        if (!customer) {
          const created = await repo.upsertCustomer(conn, { name: row.name, phone: row.phone, storeId });
          customer = { id: created.id, active: true };
          customers.set(row.phone, customer);
          if (created.created) report.customersCreated += 1;
        }
        if (row.points > 0) {
          movements.push([
            customer.id, 'CREDIT_IMPORT', row.points, storeId,
            row.externalId, row.amount, row.purchaseDate, batchId,
          ]);
          deltas.set(customer.id, (deltas.get(customer.id) ?? 0) + row.points);
          report.pointsGranted += row.points;
        }
      }

      // Ledger e cache de saldo mudam juntos, na mesma transação
      await repo.insertMovements(conn, movements);
      for (const [customerId, points] of deltas) await repo.addBalance(conn, customerId, points);

      return report;
    });
  } catch (err) {
    if (err?.code === 'ER_DUP_ENTRY') {
      if (String(err.message).includes('uq_import_batches_hash')) throw duplicate();
      throw new AppError(409, 'IMPORT_CONFLICT', 'Outra importação conflitou com esta. Tente novamente.');
    }
    throw err;
  }
}