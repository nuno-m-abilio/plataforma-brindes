// Arquivo admin-brindes.js

import { api } from '../api.js';
import { requireAuth, logout } from '../session.js';
import { showToast } from '../utils.js';

requireAuth('ADMIN');
document.querySelector('#btn-logout').addEventListener('click', logout);

const rewardModal = document.querySelector('#reward-modal');
const deleteModal = document.querySelector('#delete-modal');
const form = document.querySelector('#form-reward');

const inputId = document.querySelector('#reward-id');
const inputName = document.querySelector('#reward-name');
const inputDesc = document.querySelector('#reward-desc');
const selectStore = document.querySelector('#reward-store');
const inputCost = document.querySelector('#reward-cost');
const inputStock = document.querySelector('#reward-stock');
const inputImage = document.querySelector('#reward-image');

const searchInput = document.querySelector('#search-reward');
const storeCombobox = document.querySelector('#store-combobox');
const filterStore = document.querySelector('#filter-store');
const storeMenu = document.querySelector('#store-menu');
const filterStatus = document.querySelector('#filter-status');

let storesOptions = [];

let allRewards = [];
let rewardToDelete = null;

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

async function init() {
  try {
    const [stores, rewards] = await Promise.all([
      api('/stores'),
      api('/admin/rewards')
    ]);
    populateStores(stores);
    allRewards = rewards;
    applyFilters();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function populateStores(stores) {
  // Select do formulário (modal)
  selectStore.replaceChildren();
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = 'Selecione uma loja...';
  selectStore.appendChild(placeholder);

  stores.forEach((s) => {
    const optModal = document.createElement('option');
    optModal.value = s.id;
    optModal.textContent = s.city ? `${s.name} (${s.city})` : s.name;
    selectStore.appendChild(optModal);
  });

  storesOptions = stores;
  renderStoreMenu('');
}

function renderStoreMenu(query) {
  storeMenu.replaceChildren();
  const term = query.trim().toLowerCase();
  const matches = storesOptions.filter((s) =>
    s.name.toLowerCase().includes(term)
  );

  // Opção para limpar seleção rapidamente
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

// Fecha o dropdown ao clicar fora
document.addEventListener('click', (e) => {
  if (!storeCombobox.contains(e.target)) {
    storeMenu.classList.add('hidden');
  }
});

function applyFilters() {
  const term = searchInput.value.trim().toLowerCase();
  const storeTerm = filterStore.value.trim().toLowerCase();
  const status = filterStatus.value;

  const filtered = allRewards.filter((item) => {
    const matchesText =
      !term ||
      item.name.toLowerCase().includes(term) ||
      (item.description && item.description.toLowerCase().includes(term));

    const matchesStore =
      !storeTerm ||
      (item.storeName && item.storeName.toLowerCase().includes(storeTerm));

    let matchesStatus = true;
    if (status === 'ACTIVE') {
      matchesStatus = item.active && item.stock > 0;
    } else if (status === 'INACTIVE') {
      matchesStatus = !item.active;
    } else if (status === 'OUT_OF_STOCK') {
      matchesStatus = item.active && item.stock <= 0;
    }

    return matchesText && matchesStore && matchesStatus;
  });

  renderTable(filtered);
}

searchInput.addEventListener('input', applyFilters);
filterStore.addEventListener('input', applyFilters);
filterStatus.addEventListener('change', applyFilters);

document.querySelector('#btn-clear-filters').addEventListener('click', () => {
  searchInput.value = '';
  filterStore.value = '';
  filterStatus.value = '';
  applyFilters();
});

async function refreshRewards() {
  allRewards = await api('/admin/rewards');
  applyFilters();
}

async function toggleVisibility(item) {
  const nextActive = !item.active;
  try {
    await api(`/admin/rewards/${item.id}/status`, {
      method: 'PATCH',
      body: { active: nextActive }
    });
    showToast(
      nextActive ? 'Brinde reativado na vitrine!' : 'Brinde ocultado da vitrine.',
      'success'
    );
    await refreshRewards();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderTable(rewards) {
  const tbody = document.querySelector('#rewards-body');
  tbody.replaceChildren();

  if (!rewards.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 6;
    td.className = 'text-muted text-center';
    td.textContent = allRewards.length
      ? 'Nenhum brinde encontrado com os filtros aplicados.'
      : 'Nenhum brinde cadastrado.';
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  rewards.forEach((item) => {
    const tr = document.createElement('tr');

    const tdName = document.createElement('td');
    const strong = document.createElement('strong');
    strong.textContent = item.name;
    tdName.appendChild(strong);
    if (item.description) {
      const small = document.createElement('div');
      small.className = 'text-muted';
      small.style.fontSize = '0.82rem';
      small.textContent = item.description;
      tdName.appendChild(small);
    }

    const tdStore = document.createElement('td');
    tdStore.textContent = item.storeName;

    const tdCost = document.createElement('td');
    tdCost.textContent = `${item.pointsCost} pts`;

    const tdStock = document.createElement('td');
    tdStock.textContent = item.stock;

    const tdStatus = document.createElement('td');
    const badge = document.createElement('span');
    if (!item.active) {
      badge.className = 'badge badge-muted';
      badge.textContent = 'Oculto';
    } else if (item.stock <= 0) {
      badge.className = 'badge badge-danger';
      badge.textContent = 'Sem estoque';
    } else {
      badge.className = 'badge badge-success';
      badge.textContent = 'Ativo';
    }
    tdStatus.appendChild(badge);

    // Mantém o <td> como table-cell puro e usa um div interno para o flex
    const tdActions = document.createElement('td');
    const actionsDiv = document.createElement('div');
    actionsDiv.className = 'actions-group';

    const btnEdit = document.createElement('button');
    btnEdit.type = 'button';
    btnEdit.className = 'btn btn-sm btn-outline';
    btnEdit.textContent = 'Editar';
    btnEdit.addEventListener('click', () => openFormModal(item));

    const btnVisibility = document.createElement('button');
    btnVisibility.type = 'button';
    btnVisibility.className = item.active
      ? 'btn btn-sm btn-outline btn-status-toggle'
      : 'btn btn-sm btn-primary btn-status-toggle';
    btnVisibility.textContent = item.active ? 'Ocultar' : 'Reativar';
    btnVisibility.title = item.active
      ? 'Tirar temporariamente da vitrine'
      : 'Voltar a exibir na vitrine';
    btnVisibility.addEventListener('click', () => toggleVisibility(item));

    const btnDel = document.createElement('button');
    btnDel.type = 'button';
    btnDel.className = 'btn btn-sm btn-danger';
    btnDel.textContent = 'Excluir';
    btnDel.title = 'Excluir permanentemente';
    btnDel.addEventListener('click', () => openDeleteModal(item));

    actionsDiv.append(btnEdit, btnVisibility, btnDel);
    tdActions.appendChild(actionsDiv);

    tr.append(tdName, tdStore, tdCost, tdStock, tdStatus, tdActions);
    tbody.appendChild(tr);
  });
}

function openFormModal(reward = null) {
  clearErrors();
  if (reward) {
    document.querySelector('#modal-form-title').textContent = 'Editar Brinde';
    inputId.value = reward.id;
    inputName.value = reward.name;
    inputDesc.value = reward.description || '';
    selectStore.value = reward.storeId;
    inputCost.value = reward.pointsCost;
    inputStock.value = reward.stock;
    inputImage.value = reward.imageUrl || '';
  } else {
    document.querySelector('#modal-form-title').textContent = 'Novo Brinde';
    form.reset();
    inputId.value = '';
  }
  rewardModal.classList.remove('hidden');
}

document.querySelector('#btn-new-reward').addEventListener('click', () => openFormModal());
document.querySelector('#btn-cancel-form').addEventListener('click', () => rewardModal.classList.add('hidden'));

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearErrors();

  const name = inputName.value.trim();
  const storeId = Number(selectStore.value);
  const pointsCost = Number(inputCost.value);
  const stock = Number(inputStock.value);
  let hasError = false;

  if (!name) {
    showFieldError('#name-error', inputName, 'Informe o nome do brinde.');
    hasError = true;
  }
  if (!storeId) {
    showFieldError('#store-error', selectStore, 'Selecione a loja responsável.');
    hasError = true;
  }
  if (!pointsCost || pointsCost <= 0) {
    showFieldError('#cost-error', inputCost, 'O custo deve ser maior que zero.');
    hasError = true;
  }
  if (inputStock.value === '' || stock < 0) {
    showFieldError('#stock-error', inputStock, 'Informe um estoque válido (0 ou mais).');
    hasError = true;
  }

  if (hasError) return;

  const payload = {
    name,
    description: inputDesc.value.trim(),
    storeId,
    pointsCost,
    stock,
    imageUrl: inputImage.value.trim()
  };

  const btnSave = document.querySelector('#btn-save-reward');
  btnSave.disabled = true;
  try {
    if (inputId.value) {
      await api(`/admin/rewards/${inputId.value}`, { method: 'PUT', body: payload });
      showToast('Brinde atualizado com sucesso!', 'success');
    } else {
      await api('/admin/rewards', { method: 'POST', body: payload });
      showToast('Brinde cadastrado com sucesso!', 'success');
    }
    rewardModal.classList.add('hidden');
    await refreshRewards();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btnSave.disabled = false;
  }
});

function openDeleteModal(reward) {
  rewardToDelete = reward;
  document.querySelector('#delete-reward-name').textContent = reward.name;
  deleteModal.classList.remove('hidden');
}

document.querySelector('#btn-cancel-delete').addEventListener('click', () => {
  deleteModal.classList.add('hidden');
  rewardToDelete = null;
});

document.querySelector('#btn-confirm-delete').addEventListener('click', async () => {
  if (!rewardToDelete) return;
  const btn = document.querySelector('#btn-confirm-delete');
  btn.disabled = true;
  try {
    await api(`/admin/rewards/${rewardToDelete.id}`, { method: 'DELETE' });
    showToast('Brinde excluído permanentemente.', 'success');
    deleteModal.classList.add('hidden');
    rewardToDelete = null;
    await refreshRewards();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
});

init();