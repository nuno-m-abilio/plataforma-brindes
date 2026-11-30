// Arquivo admin-login.js

import { api } from '../api.js';
import { saveSession, getToken, getRole } from '../session.js';
import { showToast } from '../utils.js';

if (getToken() && getRole() === 'ADMIN') {
  location.href = './brindes.html';
}

const form = document.querySelector('#form-admin-login');
const inputEmail = document.querySelector('#email');
const inputPassword = document.querySelector('#password');
const emailError = document.querySelector('#email-error');
const passwordError = document.querySelector('#password-error');
const btnLogin = document.querySelector('#btn-login');

function setFieldError(el, input, message) {
  if (message) {
    el.textContent = message;
    el.classList.remove('hidden');
    input.classList.add('is-invalid');
  } else {
    el.textContent = '';
    el.classList.add('hidden');
    input.classList.remove('is-invalid');
  }
}

inputEmail.addEventListener('input', () => setFieldError(emailError, inputEmail, ''));
inputPassword.addEventListener('input', () => setFieldError(passwordError, inputPassword, ''));

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = inputEmail.value.trim();
  const password = inputPassword.value;
  let hasError = false;

  if (!email || !email.includes('@')) {
    setFieldError(emailError, inputEmail, 'Informe um e-mail válido.');
    hasError = true;
  }

  if (!password) {
    setFieldError(passwordError, inputPassword, 'Informe sua senha.');
    hasError = true;
  }

  if (hasError) return;

  btnLogin.disabled = true;
  try {
    const session = await api('/auth/admin/login', {
      method: 'POST',
      body: { email, password }
    });
    saveSession(session);
    location.href = './brindes.html';
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btnLogin.disabled = false;
  }
});