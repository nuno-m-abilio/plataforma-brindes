import { pool } from '../../db.js';

// Único lugar com SQL do módulo rewards. Sempre use queries parametrizadas (?).
// Funções que recebem `conn` rodam dentro de withTransaction.

const SELECT = `
  SELECT r.id, r.name, r.description, r.image_url AS imageUrl, r.points_cost AS pointsCost,
         r.stock, r.store_id AS storeId, s.name AS storeName, r.active
    FROM rewards r
    JOIN stores s ON s.id = r.store_id`;

// Vitrine do cliente: brinde visível, não excluído e de loja ativa
export async function listShowcase() {
  const [rows] = await pool.query(
    `${SELECT}
      WHERE r.active = 1 AND r.deleted_at IS NULL AND s.active = 1
      ORDER BY r.points_cost, r.name`
  );
  return rows;
}

// Painel admin: tudo que não foi excluído
export async function listAll() {
  const [rows] = await pool.query(`${SELECT} WHERE r.deleted_at IS NULL ORDER BY r.id DESC`);
  return rows;
}

export async function findById(id) {
  const [rows] = await pool.query(`${SELECT} WHERE r.id = ? AND r.deleted_at IS NULL`, [id]);
  return rows[0];
}

export async function findStore(id) {
  const [rows] = await pool.query('SELECT id, name, active FROM stores WHERE id = ?', [id]);
  return rows[0];
}

export async function insert({ storeId, name, description, imageUrl, pointsCost, stock }) {
  const [result] = await pool.query(
    `INSERT INTO rewards (store_id, name, description, image_url, points_cost, stock)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [storeId, name, description, imageUrl, pointsCost, stock]
  );
  return result.insertId;
}

export async function update(id, { storeId, name, description, imageUrl, pointsCost, stock }) {
  await pool.query(
    `UPDATE rewards
        SET store_id = ?, name = ?, description = ?, image_url = ?, points_cost = ?, stock = ?
      WHERE id = ?`,
    [storeId, name, description, imageUrl, pointsCost, stock, id]
  );
}

export async function setActive(id, active) {
  await pool.query('UPDATE rewards SET active = ? WHERE id = ?', [active ? 1 : 0, id]);
}

// ---- Exclusão (dentro de transação, serializada com o resgate pelo lock da linha) ----

export async function lockById(conn, id) {
  const [rows] = await conn.query(
    'SELECT id FROM rewards WHERE id = ? AND deleted_at IS NULL FOR UPDATE',
    [id]
  );
  return rows[0];
}

export async function countPendingRedemptions(conn, rewardId) {
  const [[row]] = await conn.query(
    "SELECT COUNT(*) AS total FROM redemptions WHERE reward_id = ? AND status = 'PENDENTE'",
    [rewardId]
  );
  return row.total;
}

export async function softDelete(conn, id) {
  await conn.query('UPDATE rewards SET deleted_at = NOW(), active = 0 WHERE id = ?', [id]);
}