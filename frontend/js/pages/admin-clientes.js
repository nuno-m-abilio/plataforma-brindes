// Arquivo admin-clientes.js

import { api } from '../api.js';
import { requireAuth, logout } from '../session.js';
import { formatDate, formatPhone, onlyDigits, showToast } from '../utils.js';

requireAuth('ADMIN');
document.querySelector('#btn-logout').addEventListener('click', logout);

const searchInput = document.querySelector('#search-customer');
const filterBalance = document.querySelector('#filter-balance');
const statementModal = document.querySelector('#statement-modal');

let allCustomers = [];

async function loadCustomers() {
  try {
    allCustomers = await api('/admin/customers');
    applyFilters();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function applyFilters() {
  const term = searchInput.value.trim().toLowerCase();
  const termDigits = onlyDigits(term);
  const balanceFilter = filterBalance.value;

  const filtered = allCustomers.filter((c) => {
    const matchesText =
      !term ||
      (c.name && c.name.toLowerCase().includes(term)) ||
      (termDigits && c.phone && onlyDigits(c.phone).includes(termDigits));

    const matchesBalance =
      !balanceFilter ||
      (balanceFilter === 'WITH_POINTS' && c.pointsBalance > 0) ||
      (balanceFilter === 'ZERO' && c.pointsBalance <= 0);

    return matchesText && matchesBalance;
  });

  renderTable(filtered);
}

searchInput.addEventListener('input', applyFilters);
filterBalance.addEventListener('change', applyFilters);

document.querySelector('#btn-clear-filters').addEventListener('click', () => {
  searchInput.value = '';
  filterBalance.value = '';
  applyFilters();
});

function renderTable(customers) {
  const tbody = document.querySelector('#customers-body');
  tbody.replaceChildren();

  if (!customers.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 5;
    td.className = 'text-muted text-center';
    td.textContent = allCustomers.length
      ? 'Nenhum cliente encontrado com os filtros aplicados.'
      : 'Nenhum cliente cadastrado.';
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  customers.forEach((c) => {
    const tr = document.createElement('tr');

    const tdName = document.createElement('td');
    const strong = document.createElement('strong');
    strong.textContent = c.name;
    tdName.appendChild(strong);

    const tdPhone = document.createElement('td');
    tdPhone.textContent = formatPhone(c.phone);

    const tdBalance = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = c.pointsBalance > 0 ? 'badge badge-gold' : 'badge badge-muted';
    badge.textContent = `${c.pointsBalance} pts`;
    tdBalance.appendChild(badge);

    const tdUpdated = document.createElement('td');
    tdUpdated.textContent = c.updatedAt ? formatDate(c.updatedAt) : '-';

    const tdActions = document.createElement('td');
    const actionsDiv = document.createElement('div');
    actionsDiv.className = 'actions-group';

    const btnStatement = document.createElement('button');
    btnStatement.type = 'button';
    btnStatement.className = 'btn btn-sm btn-outline';
    btnStatement.textContent = 'Ver Extrato';
    btnStatement.addEventListener('click', () => openStatementModal(c));

    actionsDiv.appendChild(btnStatement);
    tdActions.appendChild(actionsDiv);

    tr.append(tdName, tdPhone, tdBalance, tdUpdated, tdActions);
    tbody.appendChild(tr);
  });
}

async function openStatementModal(customer) {
  document.querySelector('#modal-customer-name').textContent = customer.name;
  document.querySelector('#modal-customer-phone').textContent = formatPhone(customer.phone);
  document.querySelector('#modal-customer-balance').textContent = customer.pointsBalance;

  const historyBody = document.querySelector('#modal-history-body');
  const redemptionsBody = document.querySelector('#modal-redemptions-body');
  historyBody.replaceChildren();
  redemptionsBody.replaceChildren();

  statementModal.classList.remove('hidden');

  try {
    const [history, redemptions] = await Promise.all([
      api(`/admin/customers/${customer.id}/history`),
      api(`/admin/customers/${customer.id}/redemptions`)
    ]);

    renderModalHistory(history);
    renderModalRedemptions(redemptions);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderModalHistory(list) {
  const tbody = document.querySelector('#modal-history-body');
  tbody.replaceChildren();

  if (!list.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 3;
    td.className = 'text-muted text-center';
    td.textContent = 'Nenhuma movimentação registrada.';
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  list.forEach((h) => {
    const tr = document.createElement('tr');

    const tdDate = document.createElement('td');
    tdDate.textContent = formatDate(h.createdAt);

    const tdDesc = document.createElement('td');
    tdDesc.textContent = h.description;

    const tdPts = document.createElement('td');
    const span = document.createElement('span');
    span.className = h.points >= 0 ? 'badge badge-success' : 'badge badge-danger';
    span.textContent = h.points >= 0 ? `+${h.points} pts` : `${h.points} pts`;
    tdPts.appendChild(span);

    tr.append(tdDate, tdDesc, tdPts);
    tbody.appendChild(tr);
  });
}

function renderModalRedemptions(list) {
  const tbody = document.querySelector('#modal-redemptions-body');
  tbody.replaceChildren();

  if (!list.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 5;
    td.className = 'text-muted text-center';
    td.textContent = 'Nenhum resgate solicitado por este cliente.';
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

    const tdReward = document.createElement('td');
    tdReward.textContent = `${r.rewardName} (${r.pointsCost} pts)`;

    const tdStore = document.createElement('td');
    tdStore.textContent = r.storeName;

    const tdDate = document.createElement('td');
    tdDate.textContent = formatDate(r.createdAt);

    const tdStatus = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = `badge ${
      r.status === 'RETIRADO' ? 'badge-success' : r.status === 'CANCELADO' ? 'badge-danger' : 'badge-gold'
    }`;
    badge.textContent = r.status;
    tdStatus.appendChild(badge);

    tr.append(tdCode, tdReward, tdStore, tdDate, tdStatus);
    tbody.appendChild(tr);
  });
}

document.querySelector('#btn-close-statement').addEventListener('click', () => {
  statementModal.classList.add('hidden');
});

loadCustomers();