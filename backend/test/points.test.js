// Testes de integração do módulo points. Usam o banco do .env com os dados do seed
// (rode `npm run db:setup` antes). Tudo o que os testes criam é removido no final.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { pool } from '../src/db.js';
import { signToken } from '../src/utils/token.js';

const RUN = Date.now().toString(36); // torna IDs e conteúdo dos arquivos únicos
const digits8 = () => String(Math.floor(Math.random() * 1e8)).padStart(8, '0');
const NEW_PHONE_SHORT = `449${digits8()}`; // 11 dígitos, sem DDI
const NEW_PHONE_FULL = `55${NEW_PHONE_SHORT}`;

let server;
let base;
let adminToken;
const customerToken = signToken({ id: 1, role: 'CUSTOMER' }); // Maria (seed)
let snapshot;

async function call(method, path, { token, form } = {}) {
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  });
  return { status: res.status, body: await res.json() };
}

function upload({ storeId = 1, csv, name = 'teste.csv' }) {
  const form = new FormData();
  if (storeId !== null) form.append('storeId', String(storeId));
  if (csv !== undefined) form.append('file', new Blob([csv], { type: 'text/csv' }), name);
  return call('POST', '/admin/points/import', { token: adminToken, form });
}

const balanceOf = async (id) =>
  (await pool.query('SELECT points_balance AS b FROM customers WHERE id = ?', [id]))[0][0].b;

before(async () => {
  const max = async (table) => (await pool.query(`SELECT COALESCE(MAX(id), 0) AS v FROM ${table}`))[0][0].v;
  snapshot = {
    movement: await max('point_movements'),
    purchase: await max('purchases'),
    batch: await max('import_batches'),
    customer: await max('customers'),
    balances: (await pool.query('SELECT id, points_balance, total_spent FROM customers'))[0],
  };
  server = app.listen(0);
  base = `http://localhost:${server.address().port}`;

  const login = await call('POST', '/auth/admin/login', {
    form: undefined,
  }).catch(() => null);
  void login;
  const res = await fetch(`${base}/api/auth/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'admin@brindes.local',
      password: process.env.ADMIN_PASSWORD || 'admin123',
    }),
  });
  adminToken = (await res.json()).token;
});

after(async () => {
  await pool.query('DELETE FROM point_movements WHERE id > ?', [snapshot.movement]);
  await pool.query('DELETE FROM purchases WHERE id > ?', [snapshot.purchase]);
  await pool.query('DELETE FROM import_batches WHERE id > ?', [snapshot.batch]);
  await pool.query('DELETE FROM customers WHERE id > ?', [snapshot.customer]);
  for (const { id, points_balance, total_spent } of snapshot.balances) {
    await pool.query(
      'UPDATE customers SET points_balance = ?, total_spent = ? WHERE id = ?',
      [points_balance, total_spent, id]
    );
  }
  server.close();
  await pool.end();
});

// ---------- Perfil e extrato ----------

test('/me exige token de cliente', async () => {
  assert.equal((await call('GET', '/me')).status, 401);
  assert.equal((await call('GET', '/me', { token: adminToken })).status, 403);
});

test('/me devolve nome, telefone e saldo do cliente logado', async () => {
  const r = await call('GET', '/me', { token: customerToken });
  assert.equal(r.status, 200);
  assert.equal(r.body.name, 'Maria Silva');
  assert.equal(r.body.phone, '5544999990001');
  assert.equal(r.body.pointsBalance, await balanceOf(1));
  assert.ok(r.body.updatedAt);
});

test('extrato do cliente traz descrição, pontos e data', async () => {
  const r = await call('GET', '/me/points/history', { token: customerToken });
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.body));
  const adj = r.body.find((m) => m.type === 'ADJUSTMENT');
  assert.equal(adj.description, 'Ajuste de pontos');
  assert.equal(adj.points, 10);
  assert.ok(adj.createdAt);
});

// ---------- Importação ----------

test('importação: aceita, rejeita com motivo e cria cliente novo', async () => {
  const mariaBefore = await balanceOf(1);
  const csv = [
    'id_transacao,telefone,valor,data,nome',
    `${RUN}-1,5544999990001,250.00,2026-11-01,`,
    `${RUN}-2,${NEW_PHONE_SHORT},"1.250,50",02/11/2026,Cliente Teste`,
    `${RUN}-3,5544999990002,99.99,2026-11-03,`,
    `${RUN}-4,123,100.00,2026-11-04,`,
    `${RUN}-5,5544999990002,abc,2026-11-05,`,
    `${RUN}-1,5544999990002,100.00,2026-11-06,`,
    `${RUN}-6,5544999990002,100.00,31/02/2026,`,
  ].join('\n') + '\n';

  const r = await upload({ csv, name: 'principal.csv' });
  assert.equal(r.status, 200);
  assert.equal(r.body.total, 7);
  assert.equal(r.body.accepted, 3); // Maria, cliente novo e a compra de R$ 99,99 (0 pontos)
  assert.equal(r.body.rejected, 4);
  assert.equal(r.body.pointsGranted, 14); // 2 + 12
  assert.equal(r.body.customersCreated, 1);
  // Número da linha segue a planilha (cabeçalho = linha 1)
  assert.deepEqual(r.body.errors.map((e) => e.line), [5, 6, 7, 8]);
  assert.equal(r.body.errors[0].reason, 'Telefone inválido');
  assert.equal(r.body.errors[1].reason, 'Valor numérico inválido');
  assert.equal(r.body.errors[2].reason, 'ID de transação repetido no arquivo');

  assert.equal(await balanceOf(1), mariaBefore + 2);
  const [[created]] = await pool.query(
    'SELECT name, store_id, points_balance FROM customers WHERE phone = ?', [NEW_PHONE_FULL]
  );
  assert.equal(created.name, 'Cliente Teste');
  assert.equal(created.store_id, 1);
  assert.equal(created.points_balance, 12);

  // O mesmo arquivo não entra duas vezes
  const again = await upload({ csv, name: 'principal.csv' });
  assert.equal(again.status, 409);
  assert.equal(again.body.error.code, 'DUPLICATE_FILE');
});

test('transação já importada na mesma loja é rejeitada e o lote não é registrado', async () => {
  const [[{ n: batchesBefore }]] = await pool.query('SELECT COUNT(*) AS n FROM import_batches');
  const csv = `id_transacao,telefone,valor,data\n${RUN}-1,5544999990001,100.00,2026-11-08\n`;
  const r = await upload({ csv });
  assert.equal(r.status, 200);
  assert.equal(r.body.accepted, 0);
  assert.equal(r.body.rejected, 1);
  assert.equal(r.body.errors[0].reason, 'Transação já importada anteriormente');
  const [[{ n: batchesAfter }]] = await pool.query('SELECT COUNT(*) AS n FROM import_batches');
  assert.equal(batchesAfter, batchesBefore);
});

test('compra anterior ao início do programa (setembro) é rejeitada', async () => {
  const csv = `id_transacao,telefone,valor,data\n${RUN}-OLD,5544999990001,500.00,2026-08-31\n`;
  const r = await upload({ csv });
  assert.equal(r.status, 200);
  assert.equal(r.body.accepted, 0);
  assert.equal(r.body.rejected, 1);
  assert.equal(r.body.pointsGranted, 0);
  assert.match(r.body.errors[0].reason, /^Compra anterior ao início do programa/);
});

test('o mesmo id_transacao em outra loja é aceito', async () => {
  const mariaBefore = await balanceOf(1);
  const csv = `id_transacao,telefone,valor,data\n${RUN}-1,5544999990001,100.00,2026-11-09\n`;
  const r = await upload({ storeId: 2, csv });
  assert.equal(r.status, 200);
  assert.equal(r.body.accepted, 1);
  assert.equal(await balanceOf(1), mariaBefore + 1);

  const hist = await call('GET', '/me/points/history', { token: customerToken });
  assert.equal(hist.body[0].description, 'Compra importada - Loja Shopping');
  assert.equal(hist.body[0].points, 1);
});

test('RN01: pontos usam o total acumulado, não cada compra isolada', async () => {
  const phone = `449${digits8()}`;
  const full = `55${phone}`;
  const state = async () => (await pool.query(
    'SELECT points_balance AS points, total_spent AS spent FROM customers WHERE phone = ?', [full]
  ))[0][0];
  const send = (rows, name) => upload({
    csv: ['id_transacao,telefone,valor,data', ...rows.map(([id, v]) => `${RUN}-${id},${phone},${v},2026-11-10`)].join('\n') + '\n',
    name,
  });

  // Duas compras de R$ 150 no mesmo arquivo: R$ 300 = 3 pontos (por linha seriam 2)
  const first = await send([['C1', '150.00'], ['C2', '150.00']], 'acum-1.csv');
  assert.equal(first.body.pointsGranted, 3);
  assert.deepEqual(await state(), { points: 3, spent: '300.00' });

  // R$ 60 em outro arquivo: R$ 360, ainda 3 pontos (os centavos não se perdem)
  const second = await send([['C3', '60.00']], 'acum-2.csv');
  assert.equal(second.body.accepted, 1);
  assert.equal(second.body.pointsGranted, 0);
  assert.deepEqual(await state(), { points: 3, spent: '360.00' });

  // Mais R$ 40: R$ 400 = 4 pontos. A compra de R$ 60 (0 pontos) reenviada é barrada
  const third = await send([['C3', '60.00'], ['C4', '40.00']], 'acum-3.csv');
  assert.equal(third.body.accepted, 1);
  assert.equal(third.body.rejected, 1);
  assert.equal(third.body.errors[0].reason, 'Transação já importada anteriormente');
  assert.equal(third.body.pointsGranted, 1);
  assert.deepEqual(await state(), { points: 4, spent: '400.00' });

  const [[{ credited }]] = await pool.query(
    `SELECT COALESCE(SUM(m.points), 0) AS credited FROM point_movements m
       JOIN customers c ON c.id = m.customer_id
      WHERE c.phone = ? AND m.type = 'CREDIT_IMPORT'`, [full]
  );
  assert.equal(Number(credited), 4);
});

test('CSV com ";", BOM e valor com vírgula decimal', async () => {
  const anaBefore = await balanceOf(3);
  const csv = `\uFEFFid_transacao;telefone;valor;data\n${RUN}-S1;5544999990003;100,00;2026-11-07\n`;
  const r = await upload({ csv, name: 'ponto-e-virgula.csv' });
  assert.equal(r.status, 200);
  assert.equal(r.body.accepted, 1);
  assert.equal(await balanceOf(3), anaBefore + 1);
});

test('entradas inválidas: cabeçalho, arquivo ausente, loja, tamanho e linhas demais', async () => {
  const badHeader = await upload({ csv: 'a,b,c\n1,2,3\n' });
  assert.equal(badHeader.status, 400);
  assert.equal(badHeader.body.error.code, 'INVALID_CSV');

  const noFile = await upload({});
  assert.equal(noFile.status, 400);
  assert.equal(noFile.body.error.code, 'INVALID_CSV');

  const noStore = await upload({ storeId: null, csv: 'id_transacao,telefone,valor,data\n' });
  assert.equal(noStore.body.error.code, 'INVALID_STORE');
  const badStore = await upload({ storeId: 9999, csv: 'id_transacao,telefone,valor,data\n' });
  assert.equal(badStore.body.error.code, 'INVALID_STORE');

  const big = await upload({ csv: 'x'.repeat(2 * 1024 * 1024 + 10) });
  assert.equal(big.status, 400);
  assert.equal(big.body.error.code, 'INVALID_CSV');

  const rows = Array.from({ length: 5001 }, (_, i) => `${RUN}-R${i},5544999990001,1.00,2026-11-01`);
  const tooMany = await upload({ csv: ['id_transacao,telefone,valor,data', ...rows].join('\n') });
  assert.equal(tooMany.status, 400);
  assert.equal(tooMany.body.error.code, 'INVALID_CSV');
});

test('importação exige perfil de administrador', async () => {
  const form = new FormData();
  form.append('storeId', '1');
  assert.equal((await call('POST', '/admin/points/import', { token: customerToken, form })).status, 403);
  assert.equal((await call('POST', '/admin/points/import', { form })).status, 401);
});

// ---------- Listagens do admin ----------

test('histórico de importações traz loja, arquivo, responsável e contadores', async () => {
  const r = await call('GET', '/admin/points/imports', { token: adminToken });
  assert.equal(r.status, 200);
  const last = r.body[0];
  assert.equal(last.fileName, 'ponto-e-virgula.csv');
  assert.equal(last.storeName, 'Loja Centro');
  assert.equal(last.adminName, 'Administrador');
  assert.equal(last.total, 1);
  assert.equal(last.accepted, 1);
  assert.equal(last.rejected, 0);
});

test('admin lista clientes e vê o extrato de um deles', async () => {
  const list = await call('GET', '/admin/customers', { token: adminToken });
  assert.equal(list.status, 200);
  const maria = list.body.find((c) => c.id === 1);
  assert.equal(maria.name, 'Maria Silva');
  assert.equal(typeof maria.pointsBalance, 'number');

  const hist = await call('GET', '/admin/customers/1/history', { token: adminToken });
  assert.equal(hist.status, 200);
  assert.ok(hist.body.some((m) => m.description === 'Compra importada - Loja Centro'));

  assert.equal((await call('GET', '/admin/customers/999999/history', { token: adminToken })).status, 404);
  assert.equal((await call('GET', '/admin/customers/abc/history', { token: adminToken })).status, 400);
  assert.equal((await call('GET', '/admin/customers', { token: customerToken })).status, 403);
});

// ---------- Consistência ----------

test('saldo em cache bate com a soma do ledger para todos os clientes', async () => {
  const [rows] = await pool.query(
    `SELECT c.id FROM customers c
       LEFT JOIN point_movements m ON m.customer_id = c.id
      GROUP BY c.id, c.points_balance
     HAVING c.points_balance <> COALESCE(SUM(m.points), 0)`
  );
  assert.deepEqual(rows, []);
});