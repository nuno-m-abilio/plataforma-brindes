// Arquivo resgate.js

import { api } from '../api.js';
import { requireAuth, logout } from '../session.js';
import { formatDate, showToast } from '../utils.js';

requireAuth('CUSTOMER');

document.querySelector('#btn-logout').addEventListener('click', logout);

// Alternância de Abas
const tabButtons = document.querySelectorAll('.tab-btn');
const tabPanels = document.querySelectorAll('.tab-panel');

tabButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    tabButtons.forEach((b) => b.classList.remove('active'));
    tabPanels.forEach((p) => p.classList.add('hidden'));

    btn.classList.add('active');
    document.querySelector(`#${btn.dataset.tab}`).classList.remove('hidden');
  });
});

let currentUser = null;
let selectedReward = null;

const confirmModal = document.querySelector('#confirm-modal');
const successModal = document.querySelector('#success-modal');
const btnConfirm = document.querySelector('#btn-confirm-redemption');

async function loadAll() {
  try {
    const [me, rewards, redemptions, history] = await Promise.all([
      api('/me'),
      api('/rewards'),
      api('/me/redemptions'),
      api('/me/points/history')
    ]);

    currentUser = me;
    renderHeader(me);
    renderRewards(rewards, me.pointsBalance);
    renderRedemptions(redemptions);
    renderHistory(history);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderHeader(me) {
  document.querySelector('#user-name').textContent = me.name;
  document.querySelector('#user-points').textContent = me.pointsBalance;
  document.querySelector('#user-updated').textContent = formatDate(me.updatedAt);

  const hint = document.querySelector('#zero-points-hint');
  if (me.pointsBalance === 0) {
    hint.classList.remove('hidden');
  } else {
    hint.classList.add('hidden');
  }
}

function renderRewards(rewards, balance) {
  const grid = document.querySelector('#rewards-grid');
  const empty = document.querySelector('#empty-catalog');
  grid.replaceChildren();

  if (!rewards.length) {
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');

  rewards.forEach((item) => {
    const card = document.createElement('article');
    card.className = 'reward-card';

    const img = document.createElement('img');
    img.className = 'reward-img';
    img.src = item.imageUrl || 'https://placehold.co/600x400?text=Brinde';
    img.alt = item.name;

    const body = document.createElement('div');
    body.className = 'reward-body';

    const storeBadge = document.createElement('span');
    storeBadge.className = 'badge badge-gold';
    storeBadge.style.alignSelf = 'flex-start';
    storeBadge.textContent = `Retirada: ${item.storeName}`;

    const title = document.createElement('h3');
    title.className = 'reward-title';
    title.textContent = item.name;

    const desc = document.createElement('p');
    desc.className = 'reward-desc';
    desc.textContent = item.description;

    const footer = document.createElement('div');
    footer.className = 'reward-footer';

    const cost = document.createElement('span');
    cost.className = 'points-tag';
    cost.textContent = `${item.pointsCost} pts`;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-sm btn-primary';

    if (item.stock <= 0) {
      btn.textContent = 'Sem estoque';
      btn.disabled = true;
    } else if (balance < item.pointsCost) {
      btn.textContent = `Faltam ${item.pointsCost - balance} pts`;
      btn.disabled = true;
    } else {
      btn.textContent = 'Resgatar';
      btn.addEventListener('click', () => openConfirmModal(item));
    }

    footer.append(cost, btn);
    body.append(storeBadge, title, desc, footer);
    card.append(img, body);
    grid.appendChild(card);
  });
}

function openConfirmModal(reward) {
  selectedReward = reward;
  document.querySelector('#modal-reward-name').textContent = reward.name;
  document.querySelector('#modal-store').textContent = reward.storeName;
  document.querySelector('#modal-cost').textContent = reward.pointsCost;
  document.querySelector('#modal-remaining').textContent = currentUser.pointsBalance - reward.pointsCost;
  confirmModal.classList.remove('hidden');
}

document.querySelector('#btn-cancel-modal').addEventListener('click', () => {
  confirmModal.classList.add('hidden');
  selectedReward = null;
});

btnConfirm.addEventListener('click', async () => {
  if (!selectedReward) return;
  btnConfirm.disabled = true;
  try {
    const result = await api('/redemptions', {
      method: 'POST',
      body: { rewardId: selectedReward.id }
    });

    confirmModal.classList.add('hidden');
    document.querySelector('#success-code').textContent = result.code;
    document.querySelector('#success-instructions').textContent =
      `Apresente este código na ${result.storeName} para retirar "${result.rewardName}". Também enviamos os dados para a loja.`;
    successModal.classList.remove('hidden');

    await loadAll();
  } catch (err) {
    showToast(err.message, 'error');
    confirmModal.classList.add('hidden');
    await loadAll();
  } finally {
    btnConfirm.disabled = false;
  }
});

document.querySelector('#btn-close-success').addEventListener('click', () => {
  successModal.classList.add('hidden');
});

function renderRedemptions(list) {
  const tbody = document.querySelector('#redemptions-body');
  tbody.replaceChildren();

  if (!list.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 6;
    td.className = 'text-muted text-center';
    td.textContent = 'Você ainda não realizou nenhum resgate.';
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  list.forEach((r) => {
    const tr = document.createElement('tr');

    // Célula com código oculto por padrão + botão de revelar
    const tdCode = document.createElement('td');
    const codeWrapper = document.createElement('div');
    codeWrapper.style.display = 'flex';
    codeWrapper.style.alignItems = 'center';
    codeWrapper.style.gap = '8px';

    const codeSpan = document.createElement('strong');
    codeSpan.className = 'code-mask';
    codeSpan.textContent = '••••••••';

    let visible = false;
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'btn btn-sm btn-outline btn-toggle-code';
    toggleBtn.textContent = 'Ver código';
    toggleBtn.addEventListener('click', () => {
      visible = !visible;
      codeSpan.textContent = visible ? r.code : '••••••••';
      toggleBtn.textContent = visible ? 'Ocultar' : 'Ver código';
    });

    codeWrapper.append(codeSpan, toggleBtn);
    tdCode.appendChild(codeWrapper);

    const tdReward = document.createElement('td');
    tdReward.textContent = r.rewardName;

    const tdStore = document.createElement('td');
    tdStore.textContent = r.storeName;

    const tdPts = document.createElement('td');
    tdPts.textContent = `${r.pointsCost} pts`;

    const tdDate = document.createElement('td');
    tdDate.textContent = formatDate(r.createdAt);

    const tdStatus = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = `badge ${
      r.status === 'RETIRADO' ? 'badge-success' : r.status === 'CANCELADO' ? 'badge-danger' : 'badge-gold'
    }`;
    badge.textContent = r.status;
    tdStatus.appendChild(badge);

    tr.append(tdCode, tdReward, tdStore, tdPts, tdDate, tdStatus);
    tbody.appendChild(tr);
  });
}

function renderHistory(list) {
  const tbody = document.querySelector('#history-body');
  tbody.replaceChildren();

  if (!list.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 3;
    td.className = 'text-muted text-center';
    td.textContent = 'Nenhuma movimentação registrada até o momento.';
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  list.forEach((item) => {
    const tr = document.createElement('tr');

    const tdDate = document.createElement('td');
    tdDate.textContent = formatDate(item.createdAt);

    const tdDesc = document.createElement('td');
    tdDesc.textContent = item.description;

    const tdPts = document.createElement('td');
    tdPts.style.fontWeight = '700';
    tdPts.style.color = item.points >= 0 ? 'var(--color-success)' : 'var(--color-danger)';
    tdPts.textContent = item.points >= 0 ? `+${item.points} pts` : `${item.points} pts`;

    tr.append(tdDate, tdDesc, tdPts);
    tbody.appendChild(tr);
  });
}

loadAll();