// Auditoria de consistência. Uso: npm run db:audit
// Sai com código 1 se encontrar qualquer inconsistência.
import { pool } from '../src/db.js';

const checks = [
  {
    title: 'Saldo em cache diferente da soma do ledger',
    sql: `SELECT c.id, c.name, c.points_balance AS cache,
                 COALESCE(SUM(m.points), 0) AS ledger
            FROM customers c
            LEFT JOIN point_movements m ON m.customer_id = c.id
           GROUP BY c.id, c.name, c.points_balance
          HAVING c.points_balance <> COALESCE(SUM(m.points), 0)`,
  },
  {
    title: 'Resgate sem exatamente 1 débito no ledger',
    sql: `SELECT r.id, r.code
            FROM redemptions r
           WHERE (SELECT COUNT(*) FROM point_movements m
                   WHERE m.redemption_id = r.id AND m.type = 'DEBIT_REDEMPTION') <> 1`,
  },
  {
    title: 'Resgate cancelado sem exatamente 1 estorno (ou não cancelado com estorno)',
    sql: `SELECT r.id, r.code, r.status
            FROM redemptions r
           WHERE (SELECT COUNT(*) FROM point_movements m
                   WHERE m.redemption_id = r.id AND m.type = 'REFUND_REDEMPTION')
                 <> IF(r.status = 'CANCELADO', 1, 0)`,
  },
  {
    title: 'Total gasto diferente da soma das compras importadas',
    sql: `SELECT c.id, c.name, c.total_spent AS cache,
                 COALESCE(SUM(p.amount), 0) AS purchases
            FROM customers c
            LEFT JOIN purchases p ON p.customer_id = c.id
           GROUP BY c.id, c.name, c.total_spent
          HAVING c.total_spent <> COALESCE(SUM(p.amount), 0)`,
  },
  {
    title: 'Pontos de compras diferentes de FLOOR(total gasto / 100) (RN01)',
    sql: `SELECT * FROM (
            SELECT c.id, c.name, FLOOR(c.total_spent / 100) AS expected,
                   COALESCE((SELECT SUM(m.points) FROM point_movements m
                              WHERE m.customer_id = c.id AND m.type = 'CREDIT_IMPORT'), 0) AS credited
              FROM customers c
          ) t WHERE t.expected <> t.credited`,
  },
];

let problems = 0;
try {
  for (const { title, sql } of checks) {
    const [rows] = await pool.query(sql);
    if (rows.length === 0) {
      console.log(`OK    ${title}`);
    } else {
      problems += rows.length;
      console.log(`ERRO  ${title}: ${rows.length} ocorrência(s)`);
      console.table(rows);
    }
  }
} catch (err) {
  console.error('Falha na auditoria:', err.message);
  problems = -1;
} finally {
  await pool.end();
}

if (problems !== 0) process.exitCode = 1;
else console.log('\nAuditoria concluída: nenhuma inconsistência.');