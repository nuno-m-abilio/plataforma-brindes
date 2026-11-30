// Arquivo login.js

import { api } from '../api.js';
import { saveSession, getToken, getRole } from '../session.js';
import { onlyDigits, formatPhone, showToast } from '../utils.js';

if (getToken() && getRole() === 'CUSTOMER') {
  location.href = './resgate.html';
}

const formPhone = document.querySelector('#form-phone');
const formOtp = document.querySelector('#form-otp');
const inputPhone = document.querySelector('#phone');
const inputLgpd = document.querySelector('#lgpd');
const inputCode = document.querySelector('#code');

const phoneError = document.querySelector('#phone-error');
const lgpdError = document.querySelector('#lgpd-error');
const codeError = document.querySelector('#code-error');

const displayPhone = document.querySelector('#display-phone');
const devBanner = document.querySelector('#dev-banner');
const btnRequest = document.querySelector('#btn-request');
const btnVerify = document.querySelector('#btn-verify');

let currentPhone = '';

function setFieldError(el, input, message) {
  if (message) {
    el.textContent = message;
    el.classList.remove('hidden');
    if (input) input.classList.add('is-invalid');
  } else {
    el.textContent = '';
    el.classList.add('hidden');
    if (input) input.classList.remove('is-invalid');
  }
}

inputPhone.addEventListener('input', () => setFieldError(phoneError, inputPhone, ''));
inputLgpd.addEventListener('change', () => setFieldError(lgpdError, null, ''));
inputCode.addEventListener('input', () => setFieldError(codeError, inputCode, ''));

async function requestCode(phone) {
  btnRequest.disabled = true;
  try {
    const res = await api('/auth/otp/request', {
      method: 'POST',
      body: { phone }
    });

    currentPhone = phone;
    displayPhone.textContent = formatPhone(phone);

    if (res.devCode) {
      devBanner.textContent = `Modo de teste ativo - seu código OTP é: ${res.devCode}`;
      devBanner.classList.remove('hidden');
    } else {
      devBanner.classList.add('hidden');
    }

    formPhone.classList.add('hidden');
    formOtp.classList.remove('hidden');
    inputCode.value = '';
    inputCode.focus();
    showToast(res.message || 'Código enviado por SMS!', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btnRequest.disabled = false;
  }
}

formPhone.addEventListener('submit', async (e) => {
  e.preventDefault();
  const digits = onlyDigits(inputPhone.value);
  let hasError = false;

  if (digits.length < 10) {
    setFieldError(phoneError, inputPhone, 'Informe um número de celular válido com DDD.');
    hasError = true;
  }

  if (!inputLgpd.checked) {
    setFieldError(lgpdError, null, 'Você precisa concordar com o regulamento para continuar.');
    hasError = true;
  }

  if (hasError) return;

  await requestCode(digits);
});

formOtp.addEventListener('submit', async (e) => {
  e.preventDefault();
  const code = inputCode.value.trim();

  if (code.length !== 6) {
    setFieldError(codeError, inputCode, 'Digite os 6 dígitos do código enviado por SMS.');
    return;
  }

  btnVerify.disabled = true;
  try {
    const session = await api('/auth/otp/verify', {
      method: 'POST',
      body: { phone: currentPhone, code }
    });
    saveSession(session);
    location.href = './resgate.html';
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btnVerify.disabled = false;
  }
});

document.querySelector('#btn-change-phone').addEventListener('click', (e) => {
  e.preventDefault();
  formOtp.classList.add('hidden');
  formPhone.classList.remove('hidden');
  inputPhone.focus();
});

document.querySelector('#btn-resend').addEventListener('click', async (e) => {
  e.preventDefault();
  await requestCode(currentPhone);
});