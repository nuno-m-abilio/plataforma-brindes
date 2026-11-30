import { pool } from '../../db.js';

// Único lugar com SQL do módulo points. Sempre use queries parametrizadas (?).
// Funções que recebem `conn` rodam dentro de withTransaction.

export async function findCustomerById(id) {
  const [rows] = await pool.query(
    `SELECT id, name, phone, active, points_balance AS pointsBalance, updated_at AS updatedAt
       FROM customers WHERE id = ?`,
    [id]
  );
  return rows[0];
}

export async function listCustomers() {
  const [rows] = await pool.query(
    `SELECT id, name, phone, points_balance AS pointsBalance, updated_at AS updatedAt
       FROM customers WHERE active = 1 ORDER BY name`
  );
  return rows;
}

// Extrato: movimentações mais recentes primeiro, com a descrição montada aqui
// (não existe coluna description no banco).
export async function listMovements(customerId, limit) {
  const [rows] = await pool.query(
    `SELECT m.id, m.type, m.points, m.created_at AS createdAt,
            CASE m.type
              WHEN 'CREDIT_IMPORT'      THEN CONCAT('Compra importada - ', COALESCE(s.name, 'loja parceira'))
              WHEN 'DEBIT_REDEMPTION'   THEN CONCAT('Resgate: ', COALESCE(rw.name, 'brinde'))
              WHEN 'REFUND_REDEMPTION'  THEN CONCAT('Estorno de resgate: ', COALESCE(rw.name, 'brinde'))
              ELSE 'Ajuste de pontos'
            END AS description
       FROM point_movements m
       LEFT JOIN stores s       ON s.id = m.store_id
       LEFT JOIN redemptions r  ON r.id = m.redemption_id
       LEFT JOIN rewards rw     ON rw.id = r.reward_id
      WHERE m.customer_id = ?
      ORDER BY m.id DESC
      LIMIT ?`,
    [customerId, limit]
  );
  return rows;
}

export async function findStoreById(id) {
  const [rows] = await pool.query('SELECT id, name, active FROM stores WHERE id = ?', [id]);
  return rows[0];
}

export async function findBatchByHash(fileHash) {
  const [rows] = await pool.query('SELECT id FROM import_batches WHERE file_hash = ?', [fileHash]);
  return rows[0];
}

export async function listBatches(limit) {
  const [rows] = await pool.query(
    `SELECT b.id, b.created_at AS createdAt, b.store_id AS storeId, s.name AS storeName,
            b.file_name AS fileName, a.name AS adminName,
            b.rows_total AS total, b.rows_accepted AS accepted, b.rows_rejected AS rejected
       FROM import_batches b
       JOIN stores s ON s.id = b.store_id
       JOIN admins a ON a.id = b.admin_id
      ORDER BY b.id DESC
      LIMIT ?`,
    [limit]
  );
  return rows;
}

// ---- Importação de CSV (todas dentro da transação) ----

// Devolve Map(telefone -> { id, active })
export async function findCustomersByPhones(conn, phones) {
  if (!phones.length) return new Map();
  const [rows] = await conn.query(
    'SELECT id, phone, active FROM customers WHERE phone IN (?)',
    [phones]
  );
  return new Map(rows.map((r) => [r.phone, { id: r.id, active: Boolean(r.active) }]));
}

// Devolve Set com os id_transacao já importados nesta loja, em minúsculas
// (a collation do MySQL ignora maiúsculas, então "tx1" e "TX1" são o mesmo ID).
export async function findExistingExternalIds(conn, storeId, externalIds) {
  if (!externalIds.length) return new Set();
  const [rows] = await conn.query(
    'SELECT external_id FROM purchases WHERE store_id = ? AND external_id IN (?)',
    [storeId, externalIds]
  );
  return new Set(rows.map((r) => r.external_id.toLowerCase()));
}

export async function insertBatch(conn, { adminId, storeId, fileName, fileHash, total, accepted, rejected }) {
  const [result] = await conn.query(
    `INSERT INTO import_batches
       (admin_id, store_id, file_name, file_hash, rows_total, rows_accepted, rows_rejected)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [adminId, storeId, fileName, fileHash, total, accepted, rejected]
  );
  return result.insertId;
}

// Cria o cliente ou devolve o existente (seguro contra duas importações simultâneas).
export async function upsertCustomer(conn, { name, phone, storeId }) {
  const [result] = await conn.query(
    `INSERT INTO customers (name, phone, store_id) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
    [name, phone, storeId]
  );
  return { id: result.insertId, created: result.affectedRows === 1 };
}

// Trava os clientes (em ordem de id, para duas importações não se enroscarem) e devolve
// Map(customerId -> total gasto em centavos). Dentro da trava ninguém mais soma ao total.
export async function lockSpentCents(conn, customerIds) {
  const [rows] = await conn.query(
    'SELECT id, CAST(ROUND(total_spent * 100) AS SIGNED) AS cents FROM customers WHERE id IN (?) ORDER BY id FOR UPDATE',
    [customerIds]
  );
  return new Map(rows.map((r) => [r.id, Number(r.cents)]));
}

export async function insertPurchases(conn, rows) {
  const CHUNK = 500;
  for (let i = 0; i < rows.length; i += CHUNK) {
    await conn.query(
      `INSERT INTO purchases (customer_id, store_id, external_id, amount, purchase_date, import_batch_id)
       VALUES ?`,
      [rows.slice(i, i + CHUNK)]
    );
  }
}

// Grava o novo total gasto e soma os pontos ganhos ao saldo (mesma transação do ledger)
export async function applyPurchaseTotals(conn, customerId, totalSpent, points) {
  await conn.query(
    'UPDATE customers SET total_spent = ?, points_balance = points_balance + ? WHERE id = ?',
    [totalSpent, points, customerId]
  );
}

export async function insertMovements(conn, rows) {
  const CHUNK = 500;
  for (let i = 0; i < rows.length; i += CHUNK) {
    await conn.query(
      `INSERT INTO point_movements
         (customer_id, type, points, store_id, external_id, purchase_amount, purchase_date, import_batch_id)
       VALUES ?`,
      [rows.slice(i, i + CHUNK)]
    );
  }
}
