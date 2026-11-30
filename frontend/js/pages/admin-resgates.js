// Arquivo admin-resgates.js

import { api } from '../api.js';
import { requireAuth, logout } from '../session.js';
import { formatDate, formatPhone, onlyDigits, showToast } from '../utils.js';

requireAuth('ADMIN');
document.querySelector('#btn-logout').addEventListener('click', logout);

const searchInput = document.querySelector('#search-redemption');
const storeCombobox = document.querySelector('#store-combobox');
const filterStore = document.querySelector('#filter-store');
const storeMenu = document.querySelector('#store-menu');
const statusFilter = document.querySelector('#status-filter');
const emailFilter = document.querySelector('#email-filter');
const dateFromInput = document.querySelector('#date-from');
const dateToInput = document.querySelector('#date-to');

let allRedemptions = [];
let storesOptions = [];

async function init() {
  try {
    const [stores, list] = await Promise.all([
      api('/stores'),
      api('/admin/redemptions')
    ]);
    storesOptions = stores;
    renderStoreMenu('');
    allRedemptions = list;
    applyFilters();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadRedemptions() {
  try {
    allRedemptions = await api('/admin/redemptions');
    applyFilters();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderStoreMenu(query) {
  storeMenu.replaceChildren();
  const term = query.trim().toLowerCase();
  const matches = storesOptions.filter((s) =>
    s.name.toLowerCase().includes(term)
  );

  if (!term) {
    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = 'combobox-item';
    allBtn.textContent = 'Todas as lojas';
    allBtn.addEventListener('click', () => {
      filterStore.value = '';
      storeMenu.classList.add('hidden');
      applyFilters();
    });
    storeMenu.appendChild(allBtn);
  }

  if (!matches.length) {
    const empty = document.createElement('div');
    empty.className = 'combobox-empty';
    empty.textContent = 'Nenhuma loja encontrada.';
    storeMenu.appendChild(empty);
    return;
  }

  matches.forEach((s) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'combobox-item';
    btn.textContent = s.city ? `${s.name} (${s.city})` : s.name;
    btn.addEventListener('click', () => {
      filterStore.value = s.name;
      storeMenu.classList.add('hidden');
      applyFilters();
    });
    storeMenu.appendChild(btn);
  });
}

filterStore.addEventListener('focus', () => {
  renderStoreMenu(filterStore.value);
  storeMenu.classList.remove('hidden');
});

filterStore.addEventListener('input', () => {
  renderStoreMenu(filterStore.value);
  storeMenu.classList.remove('hidden');
  applyFilters();
});

document.addEventListener('click', (e) => {
  if (!storeCombobox.contains(e.target)) {
    storeMenu.classList.add('hidden');
  }
});

function applyFilters() {
  const term = searchInput.value.trim().toLowerCase();
  const termDigits = onlyDigits(term);
  const storeTerm = filterStore.value.trim().toLowerCase();
  const status = statusFilter.value;
  const emailStatus = emailFilter.value;
  const dateFrom = dateFromInput.value;
  const dateTo = dateToInput.value;

  const filtered = allRedemptions.filter((r) => {
    const matchesText =
      !term ||
      (r.code && r.code.toLowerCase().includes(term)) ||
      (r.customerName && r.customerName.toLowerCase().includes(term)) ||
      (r.rewardName && r.rewardName.toLowerCase().includes(term)) ||
      (termDigits && r.customerPhone && onlyDigits(r.customerPhone).includes(termDigits));

    const matchesStore =
      !storeTerm ||
      (r.storeName && r.storeName.toLowerCase().includes(storeTerm));

    const matchesStatus = !status || r.status === status;

    const matchesEmail =
      !emailStatus ||
      (emailStatus === 'SENT' && Boolean(r.emailSent)) ||
      (emailStatus === 'FAILED' && !r.emailSent);

    const itemDateObj = new Date(r.createdAt);
    const itemDateStr = [
      itemDateObj.getFullYear(),
      String(itemDateObj.getMonth() + 1).padStart(2, '0'),
      String(itemDateObj.getDate()).padStart(2, '0')
    ].join('-');

    const matchesFrom = !dateFrom || itemDateStr >= dateFrom;
    const matchesTo = !dateTo || itemDateStr <= dateTo;

    return matchesText && matchesStore && matchesStatus && matchesEmail && matchesFrom && matchesTo;
  });

  renderTable(filtered);
}

searchInput.addEventListener('input', applyFilters);
statusFilter.addEventListener('change', applyFilters);
emailFilter.addEventListener('change', applyFilters);
dateFromInput.addEventListener('change', applyFilters);
dateToInput.addEventListener('change', applyFilters);

document.querySelector('#btn-clear-filters').addEventListener('click', () => {
  searchInput.value = '';
  filterStore.value = '';
  statusFilter.value = '';
  emailFilter.value = '';
  dateFromInput.value = '';
  dateToInput.value = '';
  applyFilters();
});

async function updateStatus(id, newStatus) {
  try {
    await api(`/admin/redemptions/${id}/status`, {
      method: 'PATCH',
      body: { status: newStatus }
    });
    showToast(
      newStatus === 'RETIRADO' ? 'Retirada confirmada!' : 'Resgate cancelado e pontos estornados.',
      'success'
    );
    await loadRedemptions();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function resendEmail(id, btn) {
  btn.disabled = true;
  try {
    await api(`/admin/redemptions/${id}/resend-email`, { method: 'POST' });
    showToast('E-mail reenviado para a loja com sucesso!', 'success');
    await loadRedemptions();
  } catch (err) {
    showToast(err.message, 'error');
    btn.disabled = false;
  }
}

function renderTable(list) {
  const tbody = document.querySelector('#admin-redemptions-body');
  tbody.replaceChildren();

  if (!list.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 8;
    td.className = 'text-muted text-center';
    td.textContent = allRedemptions.length
      ? 'Nenhum resgate encontrado com os filtros aplicados.'
      : 'Nenhum resgate registrado até o momento.';
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  list.forEach((r) => {
    const tr = document.createElement('tr');

    const tdCode = document.createElement('td');
    const strong = document.createElement('strong');
    strong.textContent = r.code;
    tdCode.appendChild(strong);

    const tdCustomer = document.createElement('td');
    tdCustomer.textContent = r.customerName;
    const phoneDiv = document.createElement('div');
    phoneDiv.className = 'text-muted';
    phoneDiv.style.fontSize = '0.82rem';
    phoneDiv.textContent = formatPhone(r.customerPhone);
    tdCustomer.appendChild(phoneDiv);

    const tdReward = document.createElement('td');
    tdReward.textContent = `${r.rewardName} (${r.pointsCost} pts)`;

    const tdStore = document.createElement('td');
    tdStore.textContent = r.storeName;

    const tdDate = document.createElement('td');
    tdDate.textContent = formatDate(r.createdAt);

    const tdEmail = document.createElement('td');
    const emailWrapper = document.createElement('div');
    emailWrapper.className = 'actions-group';

    const emailBadge = document.createElement('span');
    emailBadge.className = r.emailSent ? 'badge badge-success' : 'badge badge-danger';
    emailBadge.textContent = r.emailSent ? 'Enviado' : 'Falha';
    emailWrapper.appendChild(emailBadge);

    if (!r.emailSent && r.status !== 'CANCELADO') {
      const btnResend = document.createElement('button');
      btnResend.type = 'button';
      btnResend.className = 'btn btn-sm btn-outline';
      btnResend.textContent = 'Reenviar';
      btnResend.title = 'Reenviar notificação por e-mail para a loja';
      btnResend.addEventListener('click', () => resendEmail(r.id, btnResend));
      emailWrapper.appendChild(btnResend);
    }

    tdEmail.appendChild(emailWrapper);

    const tdStatus = document.createElement('td');
    const statusBadge = document.createElement('span');
    statusBadge.className = `badge ${
      r.status === 'RETIRADO' ? 'badge-success' : r.status === 'CANCELADO' ? 'badge-danger' : 'badge-gold'
    }`;
    statusBadge.textContent = r.status;
    tdStatus.appendChild(statusBadge);

    const tdActions = document.createElement('td');
    if (r.status === 'PENDENTE') {
      const actionsDiv = document.createElement('div');
      actionsDiv.className = 'actions-group';

      const btnDone = document.createElement('button');
      btnDone.type = 'button';
      btnDone.className = 'btn btn-sm btn-primary';
      btnDone.textContent = 'Retirado';
      btnDone.addEventListener('click', () => updateStatus(r.id, 'RETIRADO'));

      const btnCancel = document.createElement('button');
      btnCancel.type = 'button';
      btnCancel.className = 'btn btn-sm btn-outline';
      btnCancel.textContent = 'Cancelar';
      btnCancel.addEventListener('click', () => updateStatus(r.id, 'CANCELADO'));

      actionsDiv.append(btnDone, btnCancel);
      tdActions.appendChild(actionsDiv);
    } else {
      const span = document.createElement('span');
      span.className = 'text-muted';
      span.textContent = 'Concluído';
      tdActions.appendChild(span);
    }

    tr.append(tdCode, tdCustomer, tdReward, tdStore, tdDate, tdEmail, tdStatus, tdActions);
    tbody.appendChild(tr);
  });
}

init();