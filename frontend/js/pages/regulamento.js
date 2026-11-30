// Arquivo regulamentos.js

import { getToken, getRole } from '../session.js';

const linkHome = document.querySelector('#link-home');
if (getToken() && getRole() === 'CUSTOMER') {
  linkHome.href = './resgate.html';
  linkHome.textContent = 'Voltar à Vitrine';
}