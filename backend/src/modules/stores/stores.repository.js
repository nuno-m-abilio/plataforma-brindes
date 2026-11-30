import { pool } from '../../db.js';

// Único lugar com SQL do módulo stores. Sempre use queries parametrizadas (?).

export async function listAll() {
  const [rows] = await pool.query('SELECT id, name, city, email, active FROM stores ORDER BY name');
  return rows;
}

export async function listActive() {
  const [rows] = await pool.query('SELECT id, name, city FROM stores WHERE active = 1 ORDER BY name');
  return rows;
}

export async function findById(id) {
  const [rows] = await pool.query('SELECT id, name, city, email, active FROM stores WHERE id = ?', [id]);
  return rows[0];
}

export async function insert({ name, city, email }) {
  const [result] = await pool.query(
    'INSERT INTO stores (name, city, email) VALUES (?, ?, ?)',
    [name, city, email]
  );
  return result.insertId;
}

export async function update(id, { name, city, email }) {
  await pool.query('UPDATE stores SET name = ?, city = ?, email = ? WHERE id = ?', [name, city, email, id]);
}

export async function setActive(id, active) {
  await pool.query('UPDATE stores SET active = ? WHERE id = ?', [active ? 1 : 0, id]);
}