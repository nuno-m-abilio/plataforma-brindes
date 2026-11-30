// Testes unitários da normalização de telefone (não precisam de banco).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizePhone } from '../src/utils/phone.js';

test('DDD + número (10 ou 11 dígitos) ganha o DDI 55, com ou sem máscara', () => {
  assert.equal(normalizePhone('44999990001'), '5544999990001');
  assert.equal(normalizePhone('(44) 99999-0001'), '5544999990001');
  assert.equal(normalizePhone('4432221111'), '554432221111');
});

test('número que já tem DDI não é alterado', () => {
  assert.equal(normalizePhone('5544999990001'), '5544999990001');
  assert.equal(normalizePhone('+55 (44) 99999-0001'), '5544999990001');
});

test('entradas inválidas devolvem null', () => {
  for (const bad of ['123', '', null, undefined, 'abc', '1234567890123456']) {
    assert.equal(normalizePhone(bad), null, String(bad));
  }
});
