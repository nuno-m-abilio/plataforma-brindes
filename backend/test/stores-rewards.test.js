// Testes de integração dos módulos stores e rewards.
// Usam o banco do .env (rode `npm run db:setup` antes). O que criam é removido no final.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { pool } from '../src/db.js';
import { signToken } from '../src/utils/token.js';

const RUN = Date.now().toString(36);
const customerToken = signToken({ id: 1, role: 'CUSTOMER' }); // /rewards não consulta o banco
const storeIds = [];
let server;
let base;
let adminToken;

async function call(method, path, { token, body } = {}) {
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
}

const admin = (method, path, body) => call(method, path, { token: adminToken, body });

async function newStore(extra = {}) {
  const r = await admin('POST', '/admin/stores', {
    name: `Loja Teste ${RUN}`,
    city: 'Maringá',
    email: `teste-${RUN}@loja.local`,
    ...extra,
  });
  storeIds.push(r.body.id);
  return r.body;
}

const rewardBody = (storeId, extra = {}) => ({
  name: `Brinde ${RUN}`,
  description: 'Descrição de teste',
  imageUrl: '',
  pointsCost: 5,
  stock: 3,
  storeId,
  ...extra,
});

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
  const ids = storeIds.filter(Boolean);
  if (ids.length) {
    await pool.query('DELETE FROM rewards WHERE store_id IN (?)', [ids]);
    await pool.query('DELETE FROM stores WHERE id IN (?)', [ids]);
  }
  server.close();
  await pool.end();
});

// ---------- Lojas ----------

test('lojas exigem administrador', async () => {
  assert.equal((await call('GET', '/stores')).status, 401);
  assert.equal((await call('GET', '/stores', { token: customerToken })).status, 403);
  assert.equal((await call('GET', '/admin/stores', { token: customerToken })).status, 403);
  assert.equal((await call('POST', '/admin/stores', { token: customerToken, body: {} })).status, 403);
});

test('cadastro de loja valida nome e e-mails', async () => {
  const noName = await admin('POST', '/admin/stores', { name: '  ', email: 'a@loja.local' });
  assert.equal(noName.status, 400);
  assert.equal(noName.body.error.code, 'VALIDATION_ERROR');

  for (const email of ['', 'sem-arroba', 'a@loja.local, quebrado']) {
    const r = await admin('POST', '/admin/stores', { name: 'X', email });
    assert.equal(r.status, 400, `e-mail "${email}" deveria ser rejeitado`);
  }
});

test('cadastro de loja normaliza a lista de e-mails e devolve 201', async () => {
  const r = await admin('POST', '/admin/stores', {
    name: `Loja Multi ${RUN}`,
    city: ' Sarandi ',
    email: ' a@loja.local ,b@loja.local ',
  });
  storeIds.push(r.body.id);
  assert.equal(r.status, 201);
  assert.equal(r.body.email, 'a@loja.local, b@loja.local');
  assert.equal(r.body.city, 'Sarandi');
  assert.equal(r.body.active, true);
});

test('editar, inativar e reativar loja; /stores só lista as ativas', async () => {
  const store = await newStore();

  const upd = await admin('PUT', `/admin/stores/${store.id}`, {
    name: `Renomeada ${RUN}`, city: 'Paiçandu', email: 'novo@loja.local',
  });
  assert.equal(upd.status, 200);
  assert.equal(upd.body.name, `Renomeada ${RUN}`);

  const off = await admin('PATCH', `/admin/stores/${store.id}/status`, { active: false });
  assert.equal(off.body.active, false);

  const active = (await admin('GET', '/stores')).body;
  assert.ok(!active.some((s) => s.id === store.id));
  const all = (await admin('GET', '/admin/stores')).body;
  assert.equal(all.find((s) => s.id === store.id).active, false);

  await admin('PATCH', `/admin/stores/${store.id}/status`, { active: true });
  const again = (await admin('GET', '/stores')).body.find((s) => s.id === store.id);
  assert.deepEqual(Object.keys(again).sort(), ['city', 'id', 'name']);
});

test('loja inexistente ou id/corpo inválidos', async () => {
  assert.equal((await admin('PUT', '/admin/stores/999999', { name: 'X', email: 'a@l.local' })).body.error.code, 'STORE_NOT_FOUND');
  assert.equal((await admin('PATCH', '/admin/stores/999999/status', { active: true })).status, 404);
  assert.equal((await admin('PATCH', '/admin/stores/abc/status', { active: true })).status, 400);
  const store = await newStore();
  assert.equal((await admin('PATCH', `/admin/stores/${store.id}/status`, { active: 'sim' })).status, 400);
});

// ---------- Brindes ----------

test('cadastro de brinde valida os campos', async () => {
  const store = await newStore();
  const cases = [
    { name: '' },
    { pointsCost: 0 },
    { pointsCost: 1.5 },
    { pointsCost: null },
    { stock: -1 },
    { stock: null },
    { stock: '' },
    { storeId: null },
    { storeId: 999999 },
    { imageUrl: 'javascript:alert(1)' },
  ];
  for (const extra of cases) {
    const r = await admin('POST', '/admin/rewards', rewardBody(store.id, extra));
    assert.equal(r.status, 400, `deveria rejeitar ${JSON.stringify(extra)}`);
    assert.equal(r.body.error.code, 'VALIDATION_ERROR');
  }

  await admin('PATCH', `/admin/stores/${store.id}/status`, { active: false });
  const inactiveStore = await admin('POST', '/admin/rewards', rewardBody(store.id));
  assert.equal(inactiveStore.status, 400);
});

test('cria brinde (201) com nome da loja e o lista no painel', async () => {
  const store = await newStore();
  const r = await admin('POST', '/admin/rewards', rewardBody(store.id, { imageUrl: 'https://exemplo.com/a.jpg' }));
  assert.equal(r.status, 201);
  assert.equal(r.body.storeName, store.name);
  assert.equal(r.body.active, true);
  assert.equal(r.body.pointsCost, 5);
  assert.equal(r.body.imageUrl, 'https://exemplo.com/a.jpg');

  const list = (await admin('GET', '/admin/rewards')).body;
  assert.ok(list.some((x) => x.id === r.body.id));
});

test('vitrine: some ao ocultar, ao inativar a loja e ao excluir', async () => {
  const store = await newStore();
  const reward = (await admin('POST', '/admin/rewards', rewardBody(store.id, { stock: 0 }))).body;
  const inShowcase = async () =>
    (await call('GET', '/rewards', { token: customerToken })).body.some((x) => x.id === reward.id);

  assert.equal(await inShowcase(), true); // sem estoque continua na vitrine

  await admin('PATCH', `/admin/rewards/${reward.id}/status`, { active: false });
  assert.equal(await inShowcase(), false);
  const hidden = (await admin('GET', '/admin/rewards')).body.find((x) => x.id === reward.id);
  assert.equal(hidden.active, false); // o admin ainda vê

  await admin('PATCH', `/admin/rewards/${reward.id}/status`, { active: true });
  assert.equal(await inShowcase(), true);

  await admin('PATCH', `/admin/stores/${store.id}/status`, { active: false });
  assert.equal(await inShowcase(), false);
  await admin('PATCH', `/admin/stores/${store.id}/status`, { active: true });
  assert.equal(await inShowcase(), true);

  const del = await admin('DELETE', `/admin/rewards/${reward.id}`);
  assert.equal(del.status, 200);
  assert.equal(await inShowcase(), false);
  assert.ok(!(await admin('GET', '/admin/rewards')).body.some((x) => x.id === reward.id));
  assert.equal((await admin('DELETE', `/admin/rewards/${reward.id}`)).status, 404);
});

test('editar brinde e trocar de loja; brinde inexistente dá 404', async () => {
  const a = await newStore();
  const b = await newStore();
  const reward = (await admin('POST', '/admin/rewards', rewardBody(a.id))).body;

  const upd = await admin('PUT', `/admin/rewards/${reward.id}`, rewardBody(b.id, { name: 'Outro nome', pointsCost: 9, stock: 7 }));
  assert.equal(upd.status, 200);
  assert.equal(upd.body.name, 'Outro nome');
  assert.equal(upd.body.storeId, b.id);
  assert.equal(upd.body.pointsCost, 9);
  assert.equal(upd.body.stock, 7);

  const missing = await admin('PUT', '/admin/rewards/999999', rewardBody(b.id));
  assert.equal(missing.status, 404);
  assert.equal(missing.body.error.code, 'REWARD_NOT_FOUND');

  // Loja inativa: pode salvar sem trocar de loja, mas não pode trocar para ela
  await admin('PATCH', `/admin/stores/${b.id}/status`, { active: false });
  assert.equal((await admin('PUT', `/admin/rewards/${reward.id}`, rewardBody(b.id, { stock: 8 }))).status, 200);
  assert.equal((await admin('PUT', `/admin/rewards/${reward.id}`, rewardBody(a.id))).status, 200);
  assert.equal((await admin('PUT', `/admin/rewards/${reward.id}`, rewardBody(b.id))).status, 400);
});

test('rotas de brindes respeitam o perfil', async () => {
  assert.equal((await call('GET', '/rewards')).status, 401);
  assert.equal((await admin('GET', '/rewards')).status, 403);
  assert.equal((await call('GET', '/admin/rewards', { token: customerToken })).status, 403);
  assert.equal((await call('DELETE', '/admin/rewards/1', { token: customerToken })).status, 403);
});