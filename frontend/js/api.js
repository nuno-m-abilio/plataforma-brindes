// Arquivo api.js

import { getToken, getRole, clearSession } from './session.js';
import { mockApi } from './mock.js';

// true = dados simulados no navegador (sem back-end). false = API real em /api.
export const USE_MOCK = false;

export async function api(path, { method = 'GET', body, formData } = {}) {
  if (USE_MOCK) {
    return mockApi(path, { method, body, formData });
  }

  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let payload;
  if (formData) {
    payload = formData;
  } else if (body) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const res = await fetch(`/api${path}`, { method, headers, body: payload });
  const data = await res.json().catch(() => null);

  if (!res.ok) {
    if (res.status === 401 && token) {
      const role = getRole();
      clearSession();
      location.href = role === 'ADMIN' ? '/admin/login.html' : '/index.html';
    }
    const err = new Error(data?.error?.message || 'Erro inesperado');
    err.code = data?.error?.code;
    throw err;
  }
  return data;
}