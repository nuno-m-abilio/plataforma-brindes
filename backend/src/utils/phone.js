// Normaliza telefone para somente dígitos, com DDI.
// Com 10 ou 11 dígitos (DDD + número) acrescenta o 55; devolve null se não for um telefone válido.
// Usado no login (auth) e na importação de CSV (points), para os dois acharem o mesmo cliente.
export function normalizePhone(raw) {
  let digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  return /^[0-9]{10,15}$/.test(digits) ? digits : null;
}
