import { api } from '../api.js';
import { requireAuth, logout } from '../session.js';
import { showToast } from '../utils.js';

requireAuth('ADMIN');
document.querySelector('#btn-logout').addEventListener('click', logout);

async function loadSmsBalance() {
  try {
    const data = await api('/admin/otp/balance');
    document.querySelector('#sms-remaining').textContent = data.remaining;
    document.querySelector('#sms-used').textContent = data.used;
    document.querySelector('#sms-total').textContent = data.total;

    const alertBox = document.querySelector('#sms-alert');
    if (data.alert) {
      alertBox.classList.remove('hidden');
    } else {
      alertBox.classList.add('hidden');
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

document.querySelector('#btn-recharge-sms').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  btn.disabled = true;
  try {
    const data = await api('/admin/otp/recharge', { method: 'POST' });
    document.querySelector('#sms-remaining').textContent = data.remaining;
    document.querySelector('#sms-used').textContent = data.used;
    document.querySelector('#sms-total').textContent = data.total;
    document.querySelector('#sms-alert').classList.toggle('hidden', !data.alert);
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

const formCsv = document.querySelector('#form-csv');
const inputFile = document.querySelector('#csv-file');
const fileError = document.querySelector('#file-error');

inputFile.addEventListener('change', () => {
  fileError.classList.add('hidden');
  inputFile.classList.remove('is-invalid');
});

formCsv.addEventListener('submit', async (e) => {
  e.preventDefault();
  const file = inputFile.files[0];

  if (!file) {
    fileError.textContent = 'Selecione um arquivo .csv antes de enviar.';
    fileError.classList.remove('hidden');
    inputFile.classList.add('is-invalid');
    return;
  }

  const btnUpload = document.querySelector('#btn-upload');
  btnUpload.disabled = true;

  try {
    const formData = new FormData();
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
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btnUpload.disabled = false;
  }
});

loadSmsBalance();