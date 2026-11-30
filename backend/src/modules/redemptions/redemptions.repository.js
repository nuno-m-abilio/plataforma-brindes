import { pool } from '../../db.js';

// Único lugar com SQL do módulo redemptions. Sempre use queries parametrizadas (?).
// Funções que recebem `conn` rodam dentro de withTransaction.

// Formato do cliente (e do extrato do cliente no painel admin)
const CLIENT_SELECT = `
  SELECT r.id, r.code, rw.name AS rewardName, r.points_cost AS pointsCost, r.status,
         s.name AS storeName, r.created_at AS createdAt
    FROM redemptions r
    JOIN rewards rw ON rw.id = r.reward_id
    JOIN stores s   ON s.id = r.store_id`;

// Formato do painel admin. emailSent = status do ÚLTIMO envio registrado.
const ADMIN_SELECT = `
  SELECT r.id, r.code, c.name AS customerName, c.phone AS customerPhone,
         rw.name AS rewardName, r.points_cost AS pointsCost, s.name AS storeName, r.status,
         COALESCE((SELECT e.status = 'ENVIADO' FROM email_log e
                    WHERE e.redemption_id = r.id ORDER BY e.id DESC LIMIT 1), 0) AS emailSent,
         r.created_at AS createdAt
    FROM redemptions r
    JOIN customers c ON c.id = r.customer_id
    JOIN rewards rw  ON rw.id = r.reward_id
    JOIN stores s    ON s.id = r.store_id`;

export async function findById(id, conn = pool) {
  const [rows] = await conn.query(`${CLIENT_SELECT} WHERE r.id = ?`, [id]);
  return rows[0];
}

export async function findAdminById(id, conn = pool) {
  const [rows] = await conn.query(`${ADMIN_SELECT} WHERE r.id = ?`, [id]);
  return rows[0];
}

export async function listByCustomer(customerId) {
  const [rows] = await pool.query(`${CLIENT_SELECT} WHERE r.customer_id = ? ORDER BY r.id DESC`, [customerId]);
  return rows;
}

export async function listAdmin(status) {
  const [rows] = await pool.query(
    `${ADMIN_SELECT} ${status ? 'WHERE r.status = ?' : ''} ORDER BY r.id DESC`,
    status ? [status] : []
  );
  return rows;
}

export async function customerExists(id) {
  const [rows] = await pool.query('SELECT id FROM customers WHERE id = ?', [id]);
  return rows.length > 0;
}

// ---- Travas (sempre nesta ordem: resgate -> cliente -> brinde) ----

export async function lockCustomer(conn, id) {
  const [rows] = await conn.query(
    'SELECT id, points_balance AS pointsBalance, active FROM customers WHERE id = ? FOR UPDATE',
    [id]
  );
  return rows[0];
}

// Trava só a linha do brinde (OF r), não a da loja
export async function lockReward(conn, id) {
  const [rows] = await conn.query(
    `SELECT r.id, r.name, r.points_cost AS pointsCost, r.stock, r.active,
            r.store_id AS storeId, s.active AS storeActive
       FROM rewards r
       JOIN stores s ON s.id = r.store_id
      WHERE r.id = ? AND r.deleted_at IS NULL
        FOR UPDATE OF r`,
    [id]
  );
  return rows[0];
}

// Para o estorno: o brinde pode ter sido ocultado ou excluído depois do resgate
export async function lockRewardRow(conn, id) {
  await conn.query('SELECT id FROM rewards WHERE id = ? FOR UPDATE', [id]);
}

export async function lockRedemption(conn, id) {
  const [rows] = await conn.query(
    `SELECT id, customer_id AS customerId, reward_id AS rewardId,
            points_cost AS pointsCost, status
       FROM redemptions WHERE id = ? FOR UPDATE`,
    [id]
  );
  return rows[0];
}

// ---- Escritas ----

export async function insertRedemption(conn, { code, customerId, rewardId, storeId, pointsCost }) {
  const [result] = await conn.query(
    `INSERT INTO redemptions (code, customer_id, reward_id, store_id, points_cost)
     VALUES (?, ?, ?, ?, ?)`,
    [code, customerId, rewardId, storeId, pointsCost]
  );
  return result.insertId;
}

export async function insertMovement(conn, { customerId, type, points, redemptionId }) {
  await conn.query(
    'INSERT INTO point_movements (customer_id, type, points, redemption_id) VALUES (?, ?, ?, ?)',
    [customerId, type, points, redemptionId]
  );
}

// delta pode ser negativo (resgate) ou positivo (estorno)
export async function addBalance(conn, customerId, delta) {
  await conn.query('UPDATE customers SET points_balance = points_balance + ? WHERE id = ?', [delta, customerId]);
}

export async function addStock(conn, rewardId, delta) {
  await conn.query('UPDATE rewards SET stock = stock + ? WHERE id = ?', [delta, rewardId]);
}

export async function setStatus(conn, id, status) {
  await conn.query('UPDATE redemptions SET status = ? WHERE id = ?', [status, id]);
}