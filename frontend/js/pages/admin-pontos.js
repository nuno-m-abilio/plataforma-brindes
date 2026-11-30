// Arquivo admin-pontos.js

import { api } from '../api.js';
import { requireAuth, logout } from '../session.js';
import { formatDate, showToast } from '../utils.js';

requireAuth('ADMIN');
document.querySelector('#btn-logout').addEventListener('click', logout);

const storeCombobox = document.querySelector('#store-combobox');
const storeInput = document.querySelector('#import-store-input');
const storeIdInput = document.querySelector('#import-store-id');
const storeMenu = document.querySelector('#store-menu');
const storeError = document.querySelector('#store-error');

const formCsv = document.querySelector('#form-csv');
const inputFile = document.querySelector('#csv-file');
const fileError = document.querySelector('#file-error');

let storesOptions = [];

async function init() {
  try {
    const [stores, importHistory, smsBalance, smsEvents] = await Promise.all([
      api('/stores'),
      api('/admin/points/imports'),
      api('/admin/otp/balance'),
      api('/admin/otp/events')
    ]);

    storesOptions = stores;
    renderStoreMenu('');
    renderImportHistory(importHistory);
    renderSmsBalance(smsBalance);
    renderSmsEvents(smsEvents);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function clearStoreError() {
  storeError.classList.add('hidden');
  storeInput.classList.remove('is-invalid');
}

function renderStoreMenu(query) {
  storeMenu.replaceChildren();
  const term = query.trim().toLowerCase();
  const matches = storesOptions.filter(
    (s) =>
      s.name.toLowerCase().includes(term) ||
      (s.city && s.city.toLowerCase().includes(term))
  );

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
      storeInput.value = s.city ? `${s.name} (${s.city})` : s.name;
      storeIdInput.value = String(s.id);
      storeMenu.classList.add('hidden');
      clearStoreError();
    });
    storeMenu.appendChild(btn);
  });
}

storeInput.addEventListener('focus', () => {
  renderStoreMenu(storeInput.value);
  storeMenu.classList.remove('hidden');
});

storeInput.addEventListener('input', () => {
  // Limpa o ID selecionado caso o usuário edite o texto manualmente;
  // se o texto bater exatamente com uma loja, vincula automaticamente
  const typed = storeInput.value.trim().toLowerCase();
  const exactMatch = storesOptions.find((s) => {
    const label = s.city ? `${s.name} (${s.city})` : s.name;
    return s.name.toLowerCase() === typed || label.toLowerCase() === typed;
  });
  storeIdInput.value = exactMatch ? String(exactMatch.id) : '';

  clearStoreError();
  renderStoreMenu(storeInput.value);
  storeMenu.classList.remove('hidden');
});

document.addEventListener('click', (e) => {
  if (!storeCombobox.contains(e.target)) {
    storeMenu.classList.add('hidden');
  }
});

function renderSmsBalance(data) {
  document.querySelector('#sms-remaining').textContent = data.remaining;
  document.querySelector('#sms-used').textContent = data.used;
  document.querySelector('#sms-total').textContent = data.total;

  const alertBox = document.querySelector('#sms-alert');
  alertBox.classList.toggle('hidden', !data.alert);
}

function renderSmsEvents(events) {
  const tbody = document.querySelector('#sms-events-body');
  tbody.replaceChildren();

  if (!events || !events.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 4;
    td.className = 'text-muted text-center';
    td.textContent = 'Nenhuma ocorrência de mensageria registrada.';
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  events.forEach((ev) => {
    const tr = document.createElement('tr');

    const tdDate = document.createElement('td');
    tdDate.textContent = formatDate(ev.createdAt);

    const tdType = document.createElement('td');
    const badge = document.createElement('span');
    if (ev.type === 'RECARGA') {
      badge.className = 'badge badge-success';
      badge.textContent = `Recarga (+${ev.amount || 1000})`;
    } else if (ev.type === 'FRANQUIA_ESGOTADA') {
      badge.className = 'badge badge-warning';
      badge.textContent = 'Franquia Esgotada';
    } else {
      badge.className = 'badge badge-danger';
      badge.textContent = 'Falha no Envio';
    }
    tdType.appendChild(badge);

    const tdDetail = document.createElement('td');
    tdDetail.textContent =
      ev.detail ||
      (ev.type === 'RECARGA'
        ? 'Créditos adicionados à franquia de SMS'
        : 'Tentativa de disparo bloqueada por saldo zero');

    const tdAdmin = document.createElement('td');
    tdAdmin.textContent = ev.adminName || 'Sistema';

    tr.append(tdDate, tdType, tdDetail, tdAdmin);
    tbody.appendChild(tr);
  });
}

function renderImportHistory(list) {
  const tbody = document.querySelector('#imports-history-body');
  tbody.replaceChildren();

  if (!list || !list.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 5;
    td.className = 'text-muted text-center';
    td.textContent = 'Nenhuma importação realizada até o momento.';
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  list.forEach((item) => {
    const tr = document.createElement('tr');

    const tdDate = document.createElement('td');
    tdDate.textContent = formatDate(item.createdAt);

    const tdStore = document.createElement('td');
    tdStore.textContent = item.storeName;

    const tdFile = document.createElement('td');
    const strong = document.createElement('strong');
    strong.textContent = item.fileName;
    tdFile.appendChild(strong);

    const tdAdmin = document.createElement('td');
    tdAdmin.textContent = item.adminName || 'Administrador';

    const tdResult = document.createElement('td');
    tdResult.textContent = `${item.accepted}/${item.total} aceitas` + (item.rejected ? ` (${item.rejected} rejeitadas)` : '');

    tr.append(tdDate, tdStore, tdFile, tdAdmin, tdResult);
    tbody.appendChild(tr);
  });
}

document.querySelector('#btn-recharge-sms').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  btn.disabled = true;
  try {
    const data = await api('/admin/otp/recharge', { method: 'POST' });
    renderSmsBalance(data);
    const events = await api('/admin/otp/events');
    renderSmsEvents(events);
    showToast('Recarga de +1.000 disparos registrada!', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
});

// Download de modelo CSV padronizado (RF53)
document.querySelector('#btn-download-template').addEventListener('click', () => {
  const csvContent = 'id_transacao,telefone,valor,data\nTX1001,5544999990001,250.00,2026-11-28\nTX1002,5544999990002,100.00,2026-11-28\n';
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'modelo-pontos.csv';
  a.click();
  URL.revokeObjectURL(url);
});

inputFile.addEventListener('change', () => {
  fileError.classList.add('hidden');
  inputFile.classList.remove('is-invalid');
});

formCsv.addEventListener('submit', async (e) => {
  e.preventDefault();
  const storeId = storeIdInput.value;
  const file = inputFile.files[0];
  let hasError = false;

  if (!storeId) {
    storeError.textContent = 'Selecione uma loja válida na lista.';
    storeError.classList.remove('hidden');
    storeInput.classList.add('is-invalid');
    hasError = true;
  }

  if (!file) {
    fileError.textContent = 'Selecione um arquivo .csv antes de enviar.';
    fileError.classList.remove('hidden');
    inputFile.classList.add('is-invalid');
    hasError = true;
  }

  if (hasError) return;

  const btnUpload = document.querySelector('#btn-upload');
  btnUpload.disabled = true;

  try {
    const formData = new FormData();
    formData.append('storeId', storeId);
    formData.append('file', file);

    const report = await api('/admin/points/import', {
      method: 'POST',
      formData
    });

    document.querySelector('#res-total').textContent = report.total;
    document.querySelector('#res-accepted').textContent = report.accepted;
    document.querySelector('#res-rejected').textContent = report.rejected;

    const errorsWrapper = document.querySelector('#errors-wrapper');
    const errorsBody = document.querySelector('#errors-body');
    errorsBody.replaceChildren();

    if (report.errors && report.errors.length) {
      report.errors.forEach((err) => {
        const tr = document.createElement('tr');
        const tdLine = document.createElement('td');
        tdLine.textContent = `Linha ${err.line}`;
        const tdReason = document.createElement('td');
        tdReason.textContent = err.reason;
        tr.append(tdLine, tdReason);
        errorsBody.appendChild(tr);
      });
      errorsWrapper.classList.remove('hidden');
    } else {
      errorsWrapper.classList.add('hidden');
    }

    document.querySelector('#import-result').classList.remove('hidden');
    showToast('Importação concluída!', 'success');
    formCsv.reset();
    storeIdInput.value = '';

    const updatedHistory = await api('/admin/points/imports');
    renderImportHistory(updatedHistory);
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btnUpload.disabled = false;
  }
});

init();