// Arquivo admin-lojas.js

import { api } from '../api.js';
import { requireAuth, logout } from '../session.js';
import { showToast } from '../utils.js';

requireAuth('ADMIN');
document.querySelector('#btn-logout').addEventListener('click', logout);

const storeModal = document.querySelector('#store-modal');
const statusModal = document.querySelector('#status-modal');
const form = document.querySelector('#form-store');

const inputId = document.querySelector('#store-id');
const inputName = document.querySelector('#store-name');
const inputCity = document.querySelector('#store-city');
const inputEmail = document.querySelector('#store-email');

const searchInput = document.querySelector('#search-store');
const filterStatus = document.querySelector('#filter-status');

let allStores = [];
let storeToToggle = null;

function clearErrors() {
  document.querySelectorAll('.field-error').forEach((el) => el.classList.add('hidden'));
  document.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
}

function showFieldError(errorId, inputEl, msg) {
  const err = document.querySelector(errorId);
  err.textContent = msg;
  err.classList.remove('hidden');
  inputEl.classList.add('is-invalid');
}

function isValidEmailList(raw) {
  const emails = raw
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean);

  if (!emails.length) return false;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emails.every((email) => emailRegex.test(email));
}

async function loadStores() {
  try {
    allStores = await api('/admin/stores');
    applyFilters();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function applyFilters() {
  const term = searchInput.value.trim().toLowerCase();
  const status = filterStatus.value;

  const filtered = allStores.filter((store) => {
    const matchesText =
      !term ||
      (store.name && store.name.toLowerCase().includes(term)) ||
      (store.city && store.city.toLowerCase().includes(term)) ||
      (store.email && store.email.toLowerCase().includes(term));

    const matchesStatus =
      !status ||
      (status === 'ACTIVE' && store.active) ||
      (status === 'INACTIVE' && !store.active);

    return matchesText && matchesStatus;
  });

  renderTable(filtered);
}

searchInput.addEventListener('input', applyFilters);
filterStatus.addEventListener('change', applyFilters);

document.querySelector('#btn-clear-filters').addEventListener('click', () => {
  searchInput.value = '';
  filterStatus.value = '';
  applyFilters();
});

function renderTable(stores) {
  const tbody = document.querySelector('#stores-body');
  tbody.replaceChildren();

  if (!stores.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 5;
    td.className = 'text-muted text-center';
    td.textContent = allStores.length
      ? 'Nenhuma loja encontrada com os filtros aplicados.'
      : 'Nenhuma loja cadastrada.';
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  stores.forEach((store) => {
    const tr = document.createElement('tr');

    const tdName = document.createElement('td');
    const strong = document.createElement('strong');
    strong.textContent = store.name || `Loja #${store.id}`;
    tdName.appendChild(strong);

    const tdCity = document.createElement('td');
    tdCity.textContent = store.city || '-';

    const tdEmail = document.createElement('td');
    tdEmail.textContent = store.email;

    const tdStatus = document.createElement('td');
    const badge = document.createElement('span');
    if (store.active) {
      badge.className = 'badge badge-success';
      badge.textContent = 'Ativa';
    } else {
      badge.className = 'badge badge-muted';
      badge.textContent = 'Inativa';
    }
    tdStatus.appendChild(badge);

    const tdActions = document.createElement('td');
    const actionsDiv = document.createElement('div');
    actionsDiv.className = 'actions-group';

    const btnEdit = document.createElement('button');
    btnEdit.type = 'button';
    btnEdit.className = 'btn btn-sm btn-outline';
    btnEdit.textContent = 'Editar';
    btnEdit.addEventListener('click', () => openFormModal(store));

    const btnToggle = document.createElement('button');
    btnToggle.type = 'button';
    btnToggle.className = store.active
      ? 'btn btn-sm btn-danger btn-status-toggle'
      : 'btn btn-sm btn-primary btn-status-toggle';
    btnToggle.textContent = store.active ? 'Inativar' : 'Reativar';
    btnToggle.addEventListener('click', () => openStatusModal(store));

    actionsDiv.append(btnEdit, btnToggle);
    tdActions.appendChild(actionsDiv);

    tr.append(tdName, tdCity, tdEmail, tdStatus, tdActions);
    tbody.appendChild(tr);
  });
}

function openFormModal(store = null) {
  clearErrors();
  if (store) {
    document.querySelector('#modal-form-title').textContent = 'Editar Loja';
    inputId.value = store.id;
    inputName.value = store.name || '';
    inputCity.value = store.city || '';
    inputEmail.value = store.email || '';
  } else {
    document.querySelector('#modal-form-title').textContent = 'Nova Loja';
    form.reset();
    inputId.value = '';
  }
  storeModal.classList.remove('hidden');
  inputName.focus();
}

document.querySelector('#btn-new-store').addEventListener('click', () => openFormModal());
document.querySelector('#btn-cancel-form').addEventListener('click', () => storeModal.classList.add('hidden'));

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearErrors();

  const name = inputName.value.trim();
  const city = inputCity.value.trim();
  const email = inputEmail.value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .join(', ');

  if (!isValidEmailList(email)) {
    showFieldError('#email-error', inputEmail, 'Informe ao menos um e-mail institucional válido.');
    return;
  }

  const payload = { name, city, email };
  const btnSave = document.querySelector('#btn-save-store');
  btnSave.disabled = true;

  try {
    if (inputId.value) {
      await api(`/admin/stores/${inputId.value}`, { method: 'PUT', body: payload });
      showToast('Loja atualizada com sucesso!', 'success');
    } else {
      await api('/admin/stores', { method: 'POST', body: payload });
      showToast('Loja cadastrada com sucesso!', 'success');
    }
    storeModal.classList.add('hidden');
    await loadStores();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btnSave.disabled = false;
  }
});

function openStatusModal(store) {
  storeToToggle = store;
  const titleEl = document.querySelector('#status-modal-title');
  const descEl = document.querySelector('#status-modal-desc');
  const confirmBtn = document.querySelector('#btn-confirm-status');
  const label = store.name || store.email;

  if (store.active) {
    titleEl.textContent = 'Inativar loja?';
    descEl.textContent = `A loja "${label}" deixará de aparecer para seleção em novos brindes, mas o histórico de resgates anteriores será mantido.`;
    confirmBtn.className = 'btn btn-danger';
    confirmBtn.textContent = 'Inativar';
  } else {
    titleEl.textContent = 'Reativar loja?';
    descEl.textContent = `A loja "${label}" voltará a ficar ativa e disponível para seleção no cadastro de brindes.`;
    confirmBtn.className = 'btn btn-primary';
    confirmBtn.textContent = 'Reativar';
  }

  statusModal.classList.remove('hidden');
}

document.querySelector('#btn-cancel-status').addEventListener('click', () => {
  statusModal.classList.add('hidden');
  storeToToggle = null;
});

document.querySelector('#btn-confirm-status').addEventListener('click', async () => {
  if (!storeToToggle) return;
  const nextActive = !storeToToggle.active;
  const btn = document.querySelector('#btn-confirm-status');
  btn.disabled = true;

  try {
    await api(`/admin/stores/${storeToToggle.id}/status`, {
      method: 'PATCH',
      body: { active: nextActive }
    });
    showToast(nextActive ? 'Loja reativada com sucesso!' : 'Loja inativada com sucesso!', 'success');
    statusModal.classList.add('hidden');
    storeToToggle = null;
    await loadStores();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
});

loadStores();