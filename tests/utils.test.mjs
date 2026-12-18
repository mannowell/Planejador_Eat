import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const utils = require('../utils.js');

test('escapeHtml neutraliza markup do utilizador e de APIs', () => {
  assert.equal(utils.escapeHtml('<img src=x onerror="1">'),
    '&lt;img src=x onerror=&quot;1&quot;&gt;');
  assert.equal(utils.escapeHtml(null), '');
});

test('isSafeHttpUrl só aceita http(s)', () => {
  assert.equal(utils.isSafeHttpUrl('https://www.themealdb.com/x.jpg'), true);
  assert.equal(utils.isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(utils.isSafeHttpUrl('não é url'), false);
});

test('parseReceiptText extrai só linhas com preço, sem inventar', () => {
  const items = utils.parseReceiptText(
    'ARROZ INTEGRAL 1KG € 2,49\nTOTAL\nFEIJAO PRETO 1,89\nlinha sem preco\nX € 9,99');
  assert.deepEqual(items, [
    { name: 'ARROZ INTEGRAL 1KG', price: 2.49 },
    { name: 'FEIJAO PRETO', price: 1.89 },
  ]);
  assert.deepEqual(utils.parseReceiptText(''), []);
});

test('shoppingTotals soma preços do utilizador e conta os por preencher', () => {
  const totals = utils.shoppingTotals([
    { price: 2.5, checked: true },
    { price: 0, checked: false },
    { price: 'lixo', checked: false },
    { price: -3, checked: true },
  ]);
  assert.deepEqual(totals, { total: 2.5, checkedTotal: 2.5, unpriced: 3, count: 4 });
});

test('expenseSummary calcula semana/mês/média/máximo dos dados reais', () => {
  const now = new Date('2026-12-18T12:00:00');
  const s = utils.expenseSummary([
    { date: '2026-12-17', amount: 10 },
    { date: '2026-11-25', amount: 20 },
    { date: '2026-10-01', amount: 30 },
    { date: 'inválida', amount: 99 },
  ], now);
  assert.equal(s.weekTotal, 10);
  assert.equal(s.monthTotal, 30);
  assert.equal(s.average, 20);
  assert.equal(s.maxAmount, 30);
  assert.equal(s.count, 3);
});

test('supermarketSearchUrls codifica o produto nos links oficiais', () => {
  const urls = utils.supermarketSearchUrls('azeite & sal');
  assert.equal(urls.length, 2);
  assert.ok(urls[0].url.startsWith('https://www.continente.pt/'));
  assert.ok(urls[0].url.includes('azeite%20%26%20sal'));
  assert.ok(urls[1].url.startsWith('https://www.auchan.pt/'));
});

test('sanitizeAppData rejeita lixo e limpa campos inválidos', () => {
  assert.equal(utils.sanitizeAppData(null), null);
  assert.equal(utils.sanitizeAppData('texto'), null);
  const clean = utils.sanitizeAppData({
    peopleCount: 99,
    weeklyBudget: -5,
    mealPlan: { monday: [{ time: 'Almoço', meal: 'Sopa' }, { meal: '' }, 'lixo'] },
    shoppingList: [
      { id: 7, name: 'Arroz', quantity: 2, unit: 'kg', category: 'Mercado', price: 1.5, checked: true },
      { name: '' },
      { name: 'Leite', quantity: -1, price: 'x' },
    ],
    expenses: [{ store: 'Loja', amount: 12, date: '2026-12-01' }, { store: '', amount: 1, date: '2026-12-01' }],
    promotions: [{ store: 'Inventada' }],
    settings: { userName: 'Casa', notifications: { promotions: true } },
  });
  assert.equal(clean.peopleCount, 2);
  assert.equal(clean.weeklyBudget, 250);
  assert.deepEqual(clean.mealPlan.monday, [{ time: 'Almoço', meal: 'Sopa' }]);
  assert.equal(clean.shoppingList.length, 2);
  assert.equal(clean.shoppingList[1].quantity, 1);
  assert.equal(clean.shoppingList[1].price, 0);
  assert.equal(clean.expenses.length, 1);
  assert.equal('promotions' in clean, false);
  assert.equal('promotions' in clean.settings.notifications, false);
});

test('sanitizeAppData aceita o formato exportado {appData}', () => {
  const clean = utils.sanitizeAppData({ appData: { peopleCount: 3, shoppingList: [] } });
  assert.equal(clean.peopleCount, 3);
  assert.deepEqual(clean.shoppingList, []);
});
