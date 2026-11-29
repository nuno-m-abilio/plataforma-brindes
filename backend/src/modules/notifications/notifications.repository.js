import { pool } from '../../db.js';

// Único lugar com SQL do módulo notifications. Sempre use queries parametrizadas (?).

export async function findRedemptionForEmail(redemptionId) {
  const [rows] = await pool.query(
    `SELECT r.id, r.code, r.points_cost AS pointsCost, r.created_at AS createdAt,
            c.name AS customerName, c.phone AS customerPhone,
            rw.name AS rewardName, s.name AS storeName, s.email AS storeEmail
       FROM redemptions r
       JOIN customers c ON c.id = r.customer_id
       JOIN rewards rw  ON rw.id = r.reward_id
       JOIN stores s    ON s.id = r.store_id
      WHERE r.id = ?`,
    [redemptionId]
  );
  return rows[0];
}