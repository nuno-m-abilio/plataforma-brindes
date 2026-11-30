// Testes de integração dos módulos redemptions e notifications.
// Usam o banco do .env (rode `npm run db:setup` antes). O que criam é removido no final.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { pool } from '../src/db.js';
import { config } from '../src/config.js';
import { signToken } from '../src/utils/token.js';

const RUN = Date.now().toString(36);
const created = { stores: [], customers: [], rewards: [] };
let counter = 0;
let server;
let base;
let adminToken;

async function call(method, path, { token, body } = {}) {
  // fetch recusa body em GET/HEAD (TypeError), então ele só vai nos outros métodos
  const withBody = body !== undefined && method !== 'GET' && method !== 'HEAD';
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: {
      ...(withBody && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: withBody ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
}

const admin = (method, path, body) => call(method, path, { token: adminToken, body });
const buy = (token, rewardId) => call('POST', '/redemptions', { token, body: { rewardId } });

async function newStore() {
  const name = `Loja Resgate ${RUN}`;
  const email = `resgate-${RUN}@loja.local`;
  const [r] = await pool.query('INSERT INTO stores (name, city, email) VALUES (?, ?, ?)', [name, 'Maringá', email]);
  created.stores.push(r.insertId);
  return { id: r.insertId, name, email };
}

async function newReward(storeId, { pointsCost = 5, stock = 3 } = {}) {
  const name = `Brinde Resgate ${RUN}-${++counter}`;
  const [r] = await pool.query(
    'INSERT INTO rewards (store_id, name, points_cost, stock) VALUES (?, ?, ?, ?)',
    [storeId, name, pointsCost, stock]
  );
  created.rewards.push(r.insertId);
  return { id: r.insertId, name };
}

async function newCustomer(points) {
  const phone = `55449${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
  const [r] = await pool.query(
    'INSERT INTO customers (name, phone, points_balance) VALUES (?, ?, ?)',
    ['Cliente Resgate', phone, points]
  );
  if (points > 0) {
    await pool.query(
      "INSERT INTO point_movements (customer_id, type, points) VALUES (?, 'ADJUSTMENT', ?)",
      [r.insertId, points]
    );
  }
  created.customers.push(r.insertId);
  return { id: r.insertId, phone, token: signToken({ id: r.insertId, role: 'CUSTOMER' }) };
}

const value = async (sql, params) => (await pool.query(sql, params))[0][0].v;
const balanceOf = (id) => value('SELECT points_balance AS v FROM customers WHERE id = ?', [id]);
const stockOf = (id) => value('SELECT stock AS v FROM rewards WHERE id = ?', [id]);
const countRedemptions = (where, id) => value(`SELECT COUNT(*) AS v FROM redemptions WHERE ${where} = ?`, [id]);

before(async () => {
  server = app.listen(0);
  base = `http://localhost:${server.address().port}`;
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
  config.devMailFail = false;
  const { stores, customers, rewards } = created;
  if (customers.length) {
    await pool.query(
      'DELETE FROM email_log WHERE redemption_id IN (SELECT id FROM redemptions WHERE customer_id IN (?))',
      [customers]
    );
    await pool.query('DELETE FROM point_movements WHERE customer_id IN (?)', [customers]);
    await pool.query('DELETE FROM redemptions WHERE customer_id IN (?)', [customers]);
    await pool.query('DELETE FROM customers WHERE id IN (?)', [customers]);
  }
  if (rewards.length) await pool.query('DELETE FROM rewards WHERE id IN (?)', [rewards]);
  if (stores.length) await pool.query('DELETE FROM stores WHERE id IN (?)', [stores]);
  server.close();
  await pool.end();
});

test('rotas de resgate respeitam o perfil', async () => {
  const c = await newCustomer(0);
  assert.equal((await call('POST', '/redemptions', { body: { rewardId: 1 } })).status, 401);
  assert.equal((await admin('POST', '/redemptions', { rewardId: 1 })).status, 403);
  assert.equal((await admin('GET', '/me/redemptions')).status, 403);
  for (const [method, path] of [
    ['GET', '/admin/redemptions'],
    ['GET', `/admin/customers/${c.id}/redemptions`],
    ['PATCH', '/admin/redemptions/1/status'],
    ['POST', '/admin/redemptions/1/resend-email'],
  ]) {
    assert.equal((await call(method, path, { token: c.token, body: {} })).status, 403, `${method} ${path}`);
  }
});

test('validação do pedido e brindes que não podem ser resgatados', async () => {
  const store = await newStore();
  const c = await newCustomer(100);

  for (const body of [{}, { rewardId: 'abc' }, { rewardId: 0 }, { rewardId: 1.5 }, { rewardId: null }]) {
    const r = await call('POST', '/redemptions', { token: c.token, body });
    assert.equal(r.status, 400, `deveria rejeitar ${JSON.stringify(body)}`);
    assert.equal(r.body.error.code, 'VALIDATION_ERROR');
  }

  assert.equal((await buy(c.token, 999999)).body.error.code, 'REWARD_NOT_FOUND');

  const hidden = await newReward(store.id);
  await pool.query('UPDATE rewards SET active = 0 WHERE id = ?', [hidden.id]);
  assert.equal((await buy(c.token, hidden.id)).status, 404);

  const deleted = await newReward(store.id);
  await pool.query('UPDATE rewards SET deleted_at = NOW() WHERE id = ?', [deleted.id]);
  assert.equal((await buy(c.token, deleted.id)).status, 404);

  const inactiveStore = await newStore();
  const offStore = await newReward(inactiveStore.id);
  await pool.query('UPDATE stores SET active = 0 WHERE id = ?', [inactiveStore.id]);
  assert.equal((await buy(c.token, offStore.id)).status, 404);

  assert.equal(await balanceOf(c.id), 100);
});

test('resgate: debita pontos, baixa estoque, gera código, extrato e e-mail para a loja', async () => {
  const store = await newStore();
  const reward = await newReward(store.id, { pointsCost: 8, stock: 2 });
  const c = await newCustomer(20);

  const r = await buy(c.token, reward.id);
  assert.equal(r.status, 201);
  assert.match(r.body.code, /^[A-HJ-NP-Z2-9]{8}$/);
  assert.equal(r.body.status, 'PENDENTE');
  assert.equal(r.body.rewardName, reward.name);
  assert.equal(r.body.storeName, store.name);
  assert.equal(r.body.pointsCost, 8);
  assert.ok(r.body.createdAt);

  assert.equal(await balanceOf(c.id), 12);
  assert.equal(await stockOf(reward.id), 1);

  const hist = (await call('GET', '/me/points/history', { token: c.token })).body[0];
  assert.equal(hist.type, 'DEBIT_REDEMPTION');
  assert.equal(hist.points, -8);
  assert.equal(hist.description, `Resgate: ${reward.name}`);

  const [[mail]] = await pool.query(
    'SELECT to_email, status, subject, body FROM email_log WHERE redemption_id = ?',
    [r.body.id]
  );
  assert.equal(mail.status, 'ENVIADO');
  assert.equal(mail.to_email, store.email);
  assert.ok(mail.body.includes(r.body.code));
  assert.ok(mail.subject.includes(r.body.code));

  const mine = (await call('GET', '/me/redemptions', { token: c.token })).body;
  assert.equal(mine.length, 1);
  assert.equal(mine[0].id, r.body.id);
  assert.equal(mine[0].code, r.body.code);

  const row = (await admin('GET', '/admin/redemptions')).body.find((x) => x.id === r.body.id);
  assert.equal(row.customerName, 'Cliente Resgate');
  assert.equal(row.customerPhone, c.phone);
  assert.equal(row.emailSent, true);
});

test('saldo insuficiente e brinde sem estoque não alteram nada', async () => {
  const store = await newStore();
  const reward = await newReward(store.id, { pointsCost: 8, stock: 2 });
  const poor = await newCustomer(3);

  const r = await buy(poor.token, reward.id);
  assert.equal(r.status, 400);
  assert.equal(r.body.error.code, 'INSUFFICIENT_POINTS');
  assert.equal(r.body.error.message, 'Faltam 5 pontos para este resgate.');
  assert.equal(await balanceOf(poor.id), 3);
  assert.equal(await stockOf(reward.id), 2);
  assert.equal(await countRedemptions('customer_id', poor.id), 0);

  const empty = await newReward(store.id, { pointsCost: 1, stock: 0 });
  const rich = await newCustomer(50);
  const out = await buy(rich.token, empty.id);
  assert.equal(out.status, 400);
  assert.equal(out.body.error.code, 'OUT_OF_STOCK');
  assert.equal(await balanceOf(rich.id), 50);
});

test('corrida pelo último item: só um dos três resgates passa', async () => {
  const store = await newStore();
  const reward = await newReward(store.id, { pointsCost: 5, stock: 1 });
  const customers = await Promise.all([newCustomer(10), newCustomer(10), newCustomer(10)]);

  const results = await Promise.all(customers.map((c) => buy(c.token, reward.id)));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 400, 400]);
  for (const r of results.filter((x) => x.status === 400)) {
    assert.equal(r.body.error.code, 'OUT_OF_STOCK');
  }
  assert.equal(await stockOf(reward.id), 0);
  assert.equal(await countRedemptions('reward_id', reward.id), 1);

  const balances = await Promise.all(customers.map((c) => balanceOf(c.id)));
  assert.equal(balances.reduce((a, b) => a + b, 0), 25); // 30 - 5
});

test('duplo clique: o mesmo saldo não paga dois resgates', async () => {
  const store = await newStore();
  const reward = await newReward(store.id, { pointsCost: 10, stock: 5 });
  const c = await newCustomer(10);

  const results = await Promise.all([buy(c.token, reward.id), buy(c.token, reward.id)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 400]);
  assert.equal(results.find((r) => r.status === 400).body.error.code, 'INSUFFICIENT_POINTS');
  assert.equal(await balanceOf(c.id), 0);
  assert.equal(await stockOf(reward.id), 4);
});

test('cancelamento estorna pontos e estoque e não pode ser repetido', async () => {
  const store = await newStore();
  const reward = await newReward(store.id, { pointsCost: 8, stock: 2 });
  const c = await newCustomer(20);
  const red = (await buy(c.token, reward.id)).body;
  assert.equal(await balanceOf(c.id), 12);

  const cancel = await admin('PATCH', `/admin/redemptions/${red.id}/status`, { status: 'CANCELADO' });
  assert.equal(cancel.status, 200);
  assert.equal(cancel.body.status, 'CANCELADO');
  assert.equal(await balanceOf(c.id), 20);
  assert.equal(await stockOf(reward.id), 2);

  const hist = (await call('GET', '/me/points/history', { token: c.token })).body[0];
  assert.equal(hist.type, 'REFUND_REDEMPTION');
  assert.equal(hist.points, 8);
  assert.equal(hist.description, `Estorno de resgate: ${reward.name}`);

  for (const status of ['CANCELADO', 'RETIRADO']) {
    const again = await admin('PATCH', `/admin/redemptions/${red.id}/status`, { status });
    assert.equal(again.status, 400);
    assert.equal(again.body.error.code, 'INVALID_STATUS_TRANSITION');
  }
  assert.equal(await balanceOf(c.id), 20); // sem estorno em dobro
});

test('retirada, status inválidos e resgate inexistente', async () => {
  const store = await newStore();
  const reward = await newReward(store.id, { pointsCost: 8, stock: 3 });
  const c = await newCustomer(20);
  const first = (await buy(c.token, reward.id)).body;
  const second = (await buy(c.token, reward.id)).body;

  const done = await admin('PATCH', `/admin/redemptions/${first.id}/status`, { status: 'RETIRADO' });
  assert.equal(done.status, 200);
  assert.equal(done.body.status, 'RETIRADO');
  const cancelDone = await admin('PATCH', `/admin/redemptions/${first.id}/status`, { status: 'CANCELADO' });
  assert.equal(cancelDone.body.error.code, 'INVALID_STATUS_TRANSITION');
  assert.equal(await balanceOf(c.id), 4); // retirado não devolve pontos

  for (const status of ['XYZ', 'PENDENTE', undefined]) {
    const r = await admin('PATCH', `/admin/redemptions/${second.id}/status`, { status });
    assert.equal(r.status, 400, `status ${status}`);
    assert.equal(r.body.error.code, 'VALIDATION_ERROR');
  }

  assert.equal((await admin('PATCH', '/admin/redemptions/999999/status', { status: 'RETIRADO' })).body.error.code, 'REDEMPTION_NOT_FOUND');
  assert.equal((await admin('PATCH', '/admin/redemptions/abc/status', { status: 'RETIRADO' })).status, 400);
});

test('brinde com resgate pendente não pode ser excluído; depois da retirada pode', async () => {
  const store = await newStore();
  const reward = await newReward(store.id, { pointsCost: 5, stock: 2 });
  const c = await newCustomer(10);
  const red = (await buy(c.token, reward.id)).body;

  const blocked = await admin('DELETE', `/admin/rewards/${reward.id}`);
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.error.code, 'REWARD_HAS_PENDING_REDEMPTIONS');

  await admin('PATCH', `/admin/redemptions/${red.id}/status`, { status: 'RETIRADO' });
  assert.equal((await admin('DELETE', `/admin/rewards/${reward.id}`)).status, 200);

  // O histórico continua mostrando o brinde excluído
  const mine = (await call('GET', '/me/redemptions', { token: c.token })).body;
  assert.equal(mine[0].rewardName, reward.name);
});

test('falha no e-mail não desfaz o resgate e o reenvio funciona', async () => {
  const store = await newStore();
  const reward = await newReward(store.id, { pointsCost: 5, stock: 5 });
  const c = await newCustomer(20);
  let red;

  config.devMailFail = true;
  try {
    const r = await buy(c.token, reward.id);
    assert.equal(r.status, 201);
    red = r.body;

    const row = (await admin('GET', '/admin/redemptions')).body.find((x) => x.id === red.id);
    assert.equal(row.emailSent, false);
    const [[mail]] = await pool.query('SELECT status FROM email_log WHERE redemption_id = ?', [red.id]);
    assert.equal(mail.status, 'FALHA');

    const fail = await admin('POST', `/admin/redemptions/${red.id}/resend-email`);
    assert.equal(fail.status, 502);
    assert.equal(fail.body.error.code, 'EMAIL_FAILED');
  } finally {
    config.devMailFail = false;
  }

  const ok = await admin('POST', `/admin/redemptions/${red.id}/resend-email`);
  assert.equal(ok.status, 200);
  const row = (await admin('GET', '/admin/redemptions')).body.find((x) => x.id === red.id);
  assert.equal(row.emailSent, true);
  assert.equal(await value('SELECT COUNT(*) AS v FROM email_log WHERE redemption_id = ?', [red.id]), 3);

  await admin('PATCH', `/admin/redemptions/${red.id}/status`, { status: 'CANCELADO' });
  const cancelled = await admin('POST', `/admin/redemptions/${red.id}/resend-email`);
  assert.equal(cancelled.status, 409);
  assert.equal(cancelled.body.error.code, 'REDEMPTION_CANCELLED');

  assert.equal((await admin('POST', '/admin/redemptions/999999/resend-email')).status, 404);
});

test('listagens do admin: filtro por status e resgates de um cliente', async () => {
  const store = await newStore();
  const reward = await newReward(store.id, { pointsCost: 5, stock: 5 });
  const c = await newCustomer(20);
  const a = (await buy(c.token, reward.id)).body;
  const b = (await buy(c.token, reward.id)).body;
  await admin('PATCH', `/admin/redemptions/${b.id}/status`, { status: 'CANCELADO' });

  const pending = (await admin('GET', '/admin/redemptions?status=PENDENTE')).body;
  assert.ok(pending.every((x) => x.status === 'PENDENTE'));
  assert.ok(pending.some((x) => x.id === a.id));
  assert.ok(!pending.some((x) => x.id === b.id));
  const cancelled = (await admin('GET', '/admin/redemptions?status=CANCELADO')).body;
  assert.ok(cancelled.some((x) => x.id === b.id));
  assert.equal((await admin('GET', '/admin/redemptions?status=XYZ')).status, 400);

  const ofCustomer = await admin('GET', `/admin/customers/${c.id}/redemptions`);
  assert.equal(ofCustomer.status, 200);
  assert.deepEqual(ofCustomer.body.map((x) => x.id), [b.id, a.id]); // mais recente primeiro
  assert.equal(ofCustomer.body[0].rewardName, reward.name);

  assert.equal((await admin('GET', '/admin/customers/999999/redemptions')).body.error.code, 'CUSTOMER_NOT_FOUND');
  assert.equal((await admin('GET', '/admin/customers/abc/redemptions')).status, 400);
});

test('consistência: saldo em cache = ledger e 1 débito por resgate', async () => {
  const [mismatch] = await pool.query(
    `SELECT c.id FROM customers c
       LEFT JOIN point_movements m ON m.customer_id = c.id
      WHERE c.id IN (?)
      GROUP BY c.id, c.points_balance
     HAVING c.points_balance <> COALESCE(SUM(m.points), 0)`,
    [created.customers]
  );
  assert.deepEqual(mismatch, []);

  const [noDebit] = await pool.query(
    `SELECT r.id FROM redemptions r
      WHERE r.customer_id IN (?)
        AND (SELECT COUNT(*) FROM point_movements m
              WHERE m.redemption_id = r.id AND m.type = 'DEBIT_REDEMPTION') <> 1`,
    [created.customers]
  );
  assert.deepEqual(noDebit, []);
});