// Arquivo mock.js

import { onlyDigits } from './utils.js';

const STORAGE_KEY = 'plataforma_brindes_mock_v1';

const initialState = {
  stores: [
    { id: 1, name: 'Loja Centro', city: 'Maringá', email: 'centro@shawbrindes.local', active: true },
    { id: 2, name: 'Loja Shopping', city: 'Maringá', email: 'shopping@shawbrindes.local', active: true },
    { id: 3, name: 'Loja Zona 07', city: 'Maringá', email: 'zona07@shawbrindes.local', active: true }
  ],
  customers: [
    { id: 1, name: 'Maria Silva', phone: '5544999990001', pointsBalance: 25, updatedAt: '2026-11-28T14:00:00.000Z' },
    { id: 2, name: 'João Santos', phone: '5544999990002', pointsBalance: 8, updatedAt: '2026-11-27T10:30:00.000Z' },
    { id: 3, name: 'Ana Oliveira', phone: '5544999990003', pointsBalance: 0, updatedAt: '2026-11-25T09:00:00.000Z' }
  ],
  rewards: [
    {
      id: 1,
      name: 'Nécessaire Exclusiva',
      description: 'Nécessaire em lona premium com acabamento dourado.',
      imageUrl: 'https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=600&q=80',
      pointsCost: 10,
      stock: 6,
      storeId: 1,
      storeName: 'Loja Centro',
      active: true
    },
    {
      id: 2,
      name: 'Ecobag Clube Primas',
      description: 'Sacola ecológica 100% algodão cru reforçado.',
      imageUrl: 'https://images.unsplash.com/photo-1597484661643-2f5fef640dd1?auto=format&fit=crop&w=600&q=80',
      pointsCost: 15,
      stock: 3,
      storeId: 2,
      storeName: 'Loja Shopping',
      active: true
    },
    {
      id: 3,
      name: 'Garrafa Térmica Inox',
      description: 'Garrafa térmica 500ml parede dupla fosca.',
      imageUrl: 'https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=600&q=80',
      pointsCost: 30,
      stock: 4,
      storeId: 1,
      storeName: 'Loja Centro',
      active: true
    },
    {
      id: 4,
      name: 'Lenço Estampado Edição Limitada',
      description: 'Lenço acetinado exclusivo da coleção primavera.',
      imageUrl: 'https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=600&q=80',
      pointsCost: 20,
      stock: 0,
      storeId: 3,
      storeName: 'Loja Zona 07',
      active: true
    }
  ],
  history: [
    { id: 1, customerId: 1, type: 'CREDIT_PURCHASE', points: 15, description: 'Compra importada - Loja Centro', createdAt: '2026-11-20T15:20:00.000Z' },
    { id: 2, customerId: 1, type: 'CREDIT_PURCHASE', points: 10, description: 'Compra importada - Loja Shopping', createdAt: '2026-11-28T14:00:00.000Z' },
    { id: 3, customerId: 2, type: 'CREDIT_PURCHASE', points: 8, description: 'Compra importada - Loja Zona 07', createdAt: '2026-11-27T10:30:00.000Z' }
  ],
  imports: [
    {
      id: 1,
      storeId: 1,
      storeName: 'Loja Centro',
      fileName: 'vendas_novembro_centro.csv',
      adminName: 'Administrador',
      total: 45,
      accepted: 45,
      rejected: 0,
      createdAt: '2026-11-20T15:20:00.000Z'
    },
    {
      id: 2,
      storeId: 2,
      storeName: 'Loja Shopping',
      fileName: 'vendas_novembro_shopping.csv',
      adminName: 'Administrador',
      total: 32,
      accepted: 30,
      rejected: 2,
      createdAt: '2026-11-28T14:00:00.000Z'
    }
  ],
  redemptions: [
    {
      id: 101,
      customerId: 1,
      customerName: 'Maria Silva',
      customerPhone: '5544999990001',
      rewardId: 1,
      code: 'PRM8492A',
      rewardName: 'Nécessaire Exclusiva',
      pointsCost: 10,
      storeName: 'Loja Centro',
      status: 'RETIRADO',
      emailSent: true,
      createdAt: '2026-11-15T16:40:00.000Z'
    },
    {
      id: 102,
      customerId: 2,
      customerName: 'João Santos',
      customerPhone: '5544999990002',
      rewardId: 2,
      code: 'PRM3910B',
      rewardName: 'Ecobag Clube Primas',
      pointsCost: 15,
      storeName: 'Loja Shopping',
      status: 'PENDENTE',
      emailSent: false,
      createdAt: '2026-11-27T11:15:00.000Z'
    }
  ],
  otp: {
    total: 1000,
    used: 820,
    events: [
      { id: 1, type: 'RECARGA', amount: 1000, detail: null, createdAt: '2026-10-01T09:00:00.000Z', adminName: 'Administrador' }
    ]
  }
};

function loadDb() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initialState));
    return structuredClone(initialState);
  }
  const parsed = JSON.parse(raw);
  if (!parsed.imports) parsed.imports = structuredClone(initialState.imports);
  return parsed;
}

function saveDb(db) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

function fail(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  throw err;
}

function getCurrentCustomerId() {
  const token = sessionStorage.getItem('token') || '';
  const match = token.match(/^mock-customer-(\d+)$/);
  return match ? Number(match[1]) : 1;
}

export async function mockApi(path, { method = 'GET', body, formData } = {}) {
  await new Promise((r) => setTimeout(r, 200));
  const db = loadDb();
  const [cleanPath, queryString] = path.split('?');
  const params = new URLSearchParams(queryString || '');

  // --- AUTH ---
  if (method === 'POST' && cleanPath === '/auth/otp/request') {
    const digits = onlyDigits(body?.phone);
    if (digits.length < 10 || digits.length > 15) {
      fail(400, 'INVALID_PHONE', 'Informe um telefone válido com DDD.');
    }
    const normalized = digits.startsWith('55') ? digits : `55${digits}`;
    const customer = db.customers.find((c) => c.phone === normalized);
    if (!customer) {
      fail(404, 'PHONE_NOT_FOUND', 'Telefone não localizado na base. Procure uma loja parceira para cadastrar suas compras.');
    }
    if (db.otp.used >= db.otp.total) {
      db.otp.events.unshift({
        id: Date.now(),
        type: 'FRANQUIA_ESGOTADA',
        amount: 0,
        detail: `Solicitação bloqueada para ${normalized}`,
        createdAt: new Date().toISOString(),
        adminName: null
      });
      saveDb(db);
      fail(503, 'OTP_QUOTA_EXHAUSTED', 'Serviço de SMS temporariamente indisponível.');
    }
    db.otp.used += 1;
    saveDb(db);
    return { message: 'Código enviado por SMS.', devCode: '123456' };
  }

  if (method === 'POST' && cleanPath === '/auth/otp/verify') {
    const digits = onlyDigits(body?.phone);
    const normalized = digits.startsWith('55') ? digits : `55${digits}`;
    const customer = db.customers.find((c) => c.phone === normalized);
    if (!customer || String(body?.code).trim() !== '123456') {
      fail(400, 'OTP_INVALID', 'Código inválido ou expirado. Use 123456 no modo teste.');
    }
    return { token: `mock-customer-${customer.id}`, role: 'CUSTOMER' };
  }

  if (method === 'POST' && cleanPath === '/auth/admin/login') {
    if (body?.email !== 'admin@brindes.local' || !body?.password) {
      fail(401, 'INVALID_CREDENTIALS', 'E-mail ou senha inválidos.');
    }
    return { token: 'mock-admin-1', role: 'ADMIN' };
  }

  // --- CLIENTE ---
  if (method === 'GET' && cleanPath === '/me') {
    const customer = db.customers.find((c) => c.id === getCurrentCustomerId());
    if (!customer) fail(401, 'UNAUTHORIZED', 'Sessão inválida.');
    return customer;
  }

  if (method === 'GET' && cleanPath === '/me/points/history') {
    const cid = getCurrentCustomerId();
    return db.history
      .filter((h) => h.customerId === cid)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  if (method === 'GET' && cleanPath === '/rewards') {
    return db.rewards.filter((r) => r.active);
  }

  if (method === 'GET' && cleanPath === '/me/redemptions') {
    const cid = getCurrentCustomerId();
    return db.redemptions
      .filter((r) => r.customerId === cid)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  if (method === 'POST' && cleanPath === '/redemptions') {
    const customer = db.customers.find((c) => c.id === getCurrentCustomerId());
    const reward = db.rewards.find((r) => r.id === Number(body?.rewardId) && r.active);
    if (!reward) fail(404, 'REWARD_NOT_FOUND', 'Brinde não encontrado.');
    if (reward.stock <= 0) fail(400, 'OUT_OF_STOCK', 'Este brinde acabou de ficar sem estoque.');
    if (customer.pointsBalance < reward.pointsCost) {
      fail(400, 'INSUFFICIENT_POINTS', `Faltam ${reward.pointsCost - customer.pointsBalance} pontos para este resgate.`);
    }

    customer.pointsBalance -= reward.pointsCost;
    customer.updatedAt = new Date().toISOString();
    reward.stock -= 1;

    const code = Math.random().toString(36).substring(2, 10).toUpperCase();
    const redemption = {
      id: Date.now(),
      customerId: customer.id,
      customerName: customer.name,
      customerPhone: customer.phone,
      rewardId: reward.id,
      code,
      rewardName: reward.name,
      pointsCost: reward.pointsCost,
      storeName: reward.storeName,
      status: 'PENDENTE',
      emailSent: true,
      createdAt: new Date().toISOString()
    };

    db.redemptions.unshift(redemption);
    db.history.unshift({
      id: Date.now() + 1,
      customerId: customer.id,
      type: 'DEBIT_REDEMPTION',
      points: -reward.pointsCost,
      description: `Resgate: ${reward.name} (${code})`,
      createdAt: redemption.createdAt
    });

    saveDb(db);
    return redemption;
  }

  // --- ADMIN CUSTOMERS (CLIENTES - RF39) ---
  if (method === 'GET' && cleanPath === '/admin/customers') {
    return db.customers;
  }

  if (method === 'GET' && cleanPath.startsWith('/admin/customers/') && cleanPath.endsWith('/history')) {
    const cid = Number(cleanPath.split('/')[3]);
    return db.history
      .filter((h) => h.customerId === cid)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  if (method === 'GET' && cleanPath.startsWith('/admin/customers/') && cleanPath.endsWith('/redemptions')) {
    const cid = Number(cleanPath.split('/')[3]);
    return db.redemptions
      .filter((r) => r.customerId === cid)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  // --- STORES (LOJAS) ---
  if (method === 'GET' && cleanPath === '/stores') {
    return db.stores.filter((s) => s.active !== false);
  }

  if (method === 'GET' && cleanPath === '/admin/stores') {
    return db.stores;
  }

  if (method === 'POST' && cleanPath === '/admin/stores') {
    if (!body?.email || !String(body.email).includes('@')) {
      fail(400, 'VALIDATION_ERROR', 'Informe ao menos um e-mail institucional válido.');
    }
    const created = {
      id: Date.now(),
      name: String(body.name || '').trim() || `Loja ${db.stores.length + 1}`,
      city: String(body.city || '').trim(),
      email: String(body.email).trim(),
      active: true
    };
    db.stores.push(created);
    saveDb(db);
    return created;
  }

  if (method === 'PUT' && cleanPath.startsWith('/admin/stores/')) {
    const id = Number(cleanPath.split('/').pop());
    const store = db.stores.find((s) => s.id === id);
    if (!store) fail(404, 'STORE_NOT_FOUND', 'Loja não encontrada.');
    if (!body?.email || !String(body.email).includes('@')) {
      fail(400, 'VALIDATION_ERROR', 'Informe ao menos um e-mail institucional válido.');
    }

    store.name = body.name !== undefined ? String(body.name).trim() : store.name;
    store.city = body.city !== undefined ? String(body.city).trim() : store.city;
    store.email = String(body.email).trim();

    db.rewards.forEach((r) => {
      if (r.storeId === store.id) {
        r.storeName = store.name || `Loja #${store.id}`;
      }
    });

    saveDb(db);
    return store;
  }

  if (method === 'PATCH' && cleanPath.startsWith('/admin/stores/') && cleanPath.endsWith('/status')) {
    const id = Number(cleanPath.split('/')[3]);
    const store = db.stores.find((s) => s.id === id);
    if (!store) fail(404, 'STORE_NOT_FOUND', 'Loja não encontrada.');

    store.active = Boolean(body?.active);
    saveDb(db);
    return store;
  }

  // --- ADMIN REWARDS ---
  if (method === 'GET' && cleanPath === '/admin/rewards') {
    return db.rewards;
  }

  if (method === 'POST' && cleanPath === '/admin/rewards') {
    const store = db.stores.find((s) => s.id === Number(body?.storeId));
    if (!body?.name || !store || Number(body?.pointsCost) <= 0 || Number(body?.stock) < 0) {
      fail(400, 'VALIDATION_ERROR', 'Preencha todos os campos obrigatórios corretamente.');
    }
    const created = {
      id: Date.now(),
      name: body.name,
      description: body.description || '',
      imageUrl: body.imageUrl || 'https://images.unsplash.com/photo-1513885535751-8b9238bd345a?auto=format&fit=crop&w=600&q=80',
      pointsCost: Number(body.pointsCost),
      stock: Number(body.stock),
      storeId: store.id,
      storeName: store.name,
      active: true
    };
    db.rewards.push(created);
    saveDb(db);
    return created;
  }

  if (method === 'PUT' && cleanPath.startsWith('/admin/rewards/')) {
    const id = Number(cleanPath.split('/').pop());
    const reward = db.rewards.find((r) => r.id === id);
    if (!reward) fail(404, 'REWARD_NOT_FOUND', 'Brinde não encontrado.');
    const store = db.stores.find((s) => s.id === Number(body?.storeId)) || db.stores[0];

    reward.name = body.name ?? reward.name;
    reward.description = body.description ?? reward.description;
    reward.imageUrl = body.imageUrl ?? reward.imageUrl;
    reward.pointsCost = Number(body.pointsCost ?? reward.pointsCost);
    reward.stock = Number(body.stock ?? reward.stock);
    reward.storeId = store.id;
    reward.storeName = store.name;

    saveDb(db);
    return reward;
  }

  if (method === 'PATCH' && cleanPath.startsWith('/admin/rewards/') && cleanPath.endsWith('/status')) {
    const id = Number(cleanPath.split('/')[3]);
    const reward = db.rewards.find((r) => r.id === id);
    if (!reward) fail(404, 'REWARD_NOT_FOUND', 'Brinde não encontrado.');

    reward.active = Boolean(body?.active);
    saveDb(db);
    return reward;
  }

  if (method === 'DELETE' && cleanPath.startsWith('/admin/rewards/')) {
    const id = Number(cleanPath.split('/').pop());
    const index = db.rewards.findIndex((r) => r.id === id);
    if (index === -1) fail(404, 'REWARD_NOT_FOUND', 'Brinde não encontrado.');

    const hasPendingRedemptions = db.redemptions.some(
      (red) => red.rewardId === id && red.status === 'PENDENTE'
    );
    if (hasPendingRedemptions) {
      fail(
        409,
        'REWARD_HAS_PENDING_REDEMPTIONS',
        'Este brinde possui resgates pendentes de retirada e não pode ser excluído. Conclua os resgates ou use "Ocultar".'
      );
    }

    db.rewards.splice(index, 1);
    saveDb(db);
    return { message: 'Brinde excluído permanentemente.' };
  }

  // --- ADMIN REDEMPTIONS ---
  if (method === 'GET' && cleanPath === '/admin/redemptions') {
    const statusFilter = params.get('status');
    if (statusFilter) {
      return db.redemptions.filter((r) => r.status === statusFilter);
    }
    return db.redemptions;
  }

  if (method === 'PATCH' && cleanPath.endsWith('/status')) {
    const id = Number(cleanPath.split('/')[3]);
    const redemption = db.redemptions.find((r) => r.id === id);
    if (!redemption) fail(404, 'REDEMPTION_NOT_FOUND', 'Resgate não encontrado.');
    if (redemption.status !== 'PENDENTE') {
      fail(400, 'INVALID_STATUS_TRANSITION', 'Apenas resgates pendentes podem ser alterados.');
    }

    redemption.status = body.status;
    if (body.status === 'CANCELADO') {
      const customer = db.customers.find((c) => c.id === redemption.customerId);
      const reward = db.rewards.find((r) => r.id === redemption.rewardId);
      if (customer) {
        customer.pointsBalance += redemption.pointsCost;
        db.history.unshift({
          id: Date.now(),
          customerId: customer.id,
          type: 'REFUND_REDEMPTION',
          points: redemption.pointsCost,
          description: `Estorno de resgate cancelado (${redemption.code})`,
          createdAt: new Date().toISOString()
        });
      }
      if (reward) reward.stock += 1;
    }

    saveDb(db);
    return redemption;
  }

  if (method === 'POST' && cleanPath.startsWith('/admin/redemptions/') && cleanPath.endsWith('/resend-email')) {
    const id = Number(cleanPath.split('/')[3]);
    const redemption = db.redemptions.find((r) => r.id === id);
    if (!redemption) fail(404, 'REDEMPTION_NOT_FOUND', 'Resgate não encontrado.');

    redemption.emailSent = true;
    saveDb(db);
    return { message: 'E-mail reenviado com sucesso.', redemption };
  }

  // --- ADMIN POINTS & SMS ---
  if (method === 'GET' && cleanPath === '/admin/points/imports') {
    return db.imports;
  }

  if (method === 'POST' && cleanPath === '/admin/points/import') {
    const file = formData?.get('file');
    const storeId = Number(formData?.get('storeId'));
    const store = db.stores.find((s) => s.id === storeId);

    if (!store) {
      fail(400, 'INVALID_STORE', 'Selecione uma loja de origem válida.');
    }
    if (!file) {
      fail(400, 'INVALID_CSV', 'Selecione um arquivo CSV válido.');
    }

    const now = new Date().toISOString();
    const customer = db.customers[0];
    customer.pointsBalance += 5;
    customer.updatedAt = now;

    db.history.unshift({
      id: Date.now(),
      customerId: customer.id,
      type: 'CREDIT_PURCHASE',
      points: 5,
      description: `Compra importada - ${store.name}`,
      createdAt: now
    });

    const report = {
      total: 12,
      accepted: 11,
      rejected: 1,
      errors: [{ line: 8, reason: 'Telefone fora do padrão (menos de 10 dígitos)' }]
    };

    db.imports.unshift({
      id: Date.now() + 1,
      storeId: store.id,
      storeName: store.name,
      fileName: file.name || 'lote_importado.csv',
      adminName: 'Administrador',
      total: report.total,
      accepted: report.accepted,
      rejected: report.rejected,
      createdAt: now
    });

    saveDb(db);
    return report;
  }

  if (method === 'GET' && cleanPath === '/admin/otp/balance') {
    const remaining = Math.max(0, db.otp.total - db.otp.used);
    return {
      total: db.otp.total,
      used: db.otp.used,
      remaining,
      alert: remaining <= db.otp.total * 0.2
    };
  }

  if (method === 'POST' && cleanPath === '/admin/otp/recharge') {
    db.otp.total += 1000;
    db.otp.events.unshift({
      id: Date.now(),
      type: 'RECARGA',
      amount: 1000,
      detail: null,
      createdAt: new Date().toISOString(),
      adminName: 'Administrador'
    });
    saveDb(db);
    const remaining = db.otp.total - db.otp.used;
    return {
      total: db.otp.total,
      used: db.otp.used,
      remaining,
      alert: remaining <= db.otp.total * 0.2
    };
  }

  if (method === 'GET' && cleanPath === '/admin/otp/events') {
    return db.otp.events;
  }

  fail(404, 'NOT_FOUND', `Rota mock não implementada: ${method} ${cleanPath}`);
}