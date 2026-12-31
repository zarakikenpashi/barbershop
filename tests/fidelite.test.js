import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import { forwardLoyalty } from '../api/fidelite.js';

const script = readFileSync(new URL('../google-apps-script/Fidelite.gs', import.meta.url), 'utf8');
const CODE = 'abc123def4';
const STAFF = 'coiffeur-secret';
const DAY = 24 * 60 * 60000;

function service() {
  const sheets = { 'Clients fidélité': [], Visites: [] };
  const staff = [['Moussa', STAFF], ['Court', '1234'], ['', '']];
  const settings = { getLastRow: () => 6, getRange: row => ({ getValue: () => CODE, getValues: () => staff.slice(row - 4) }) };
  let now = Date.parse('2027-01-04T10:00:00Z');
  let draw = 0.99;
  let locked = false;
  const sheet = rows => ({
    getLastRow: () => rows.length + 1,
    appendRow: row => rows.push([...row]),
    getRange: (row, column, count = 1, width = 1) => ({
      getValues: () => rows.slice(row - 2, row - 2 + count).map(values => values.slice(column - 1, column - 1 + width)),
      setValue: value => { rows[row - 2][column - 1] = value; },
      setValues: values => values.forEach((line, i) => { rows[row - 2 + i] ??= []; line.forEach((value, j) => { rows[row - 2 + i][column - 1 + j] = value; }); }),
    }),
  });
  class FakeDate extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  const context = vm.createContext({
    Date: FakeDate,
    Math: Object.assign(Object.create(Math), { random: () => draw, floor: Math.floor }),
    PropertiesService: { getScriptProperties: () => ({ getProperty: key => ({ SPREADSHEET_ID: 'x' })[key] || null }) },
    SpreadsheetApp: { openById: () => ({ getSheetByName: name => (name === 'Réglages' ? settings : sheets[name] && sheet(sheets[name])) }) },
    LockService: { getScriptLock: () => ({ waitLock: () => { locked = true; }, hasLock: () => locked, releaseLock: () => { locked = false; } }) },
    Utilities: {
      getUuid: randomUUID,
      formatDate: date => date.toISOString().slice(0, 10),
    },
    ContentService: { createTextOutput: text => ({ setMimeType: () => text }), MimeType: { JSON: 'json' } },
    console: { error() {} },
  });
  vm.runInContext(script, context);
  const request = data => JSON.parse(context.doPost({ postData: { contents: JSON.stringify(data) } }));
  return {
    clients: sheets['Clients fidélité'], visits: sheets.Visites, context, request,
    setDraw: value => { draw = value; },
    wait: ms => { now += ms; },
    join: (extra = {}) => request({ action: 'join', token: randomUUID(), code: CODE, nomPrenom: 'Yao Kouassi', contact: '07 00 00 00 01', ...extra }),
    card: token => request({ action: 'card', token }),
    staff: (action, extra = {}) => request({ action, staffCode: STAFF, visitId: randomUUID(), ...extra }),
  };
}

// Client inscrit avec n coupes, une par jour ; le tirage de la dernière est choisi.
function withCuts(n, lastDraw = 0.99) {
  const app = service();
  const { token, scanCode: id } = app.join();
  for (let i = 1; i <= n; i++) {
    if (i === n) app.setDraw(lastDraw);
    assert.equal(app.staff('stamp', { id }).ok, true);
    app.wait(DAY);
  }
  return { app, token, id };
}

test('inscription unique : carte vide avec son propre QR code, sans tampon', () => {
  const app = service();
  const card = app.join();
  assert.equal(card.stamps, 0);
  assert.match(card.scanCode, /^[a-f0-9]{16}$/);
  assert.notEqual(card.scanCode, card.token);
  assert.equal(app.visits.length, 0);
  assert.deepEqual(app.card(card.token), card);
});

test('un numéro connu ne suffit pas pour ouvrir la carte d’un autre', () => {
  const app = service();
  const first = app.join();
  const other = app.join({ contact: '+225 07 00 00 00 01' });
  assert.equal(other.code, 'ALREADY_JOINED');
  assert.equal(other.token, undefined);
  // Même téléphone, demande répétée après une coupure réseau.
  assert.deepEqual(app.join({ token: first.token }), first);
  assert.equal(app.clients.length, 1);
});

test('inscription : ancien QR code, numéro ou nom invalides refusés', () => {
  const app = service();
  for (const code of ['autre', '', null]) assert.equal(app.join({ code }).code, 'WRONG_QR');
  for (const contact of ['88405840', '22588405840', 'abc', '=1+1']) assert.equal(app.join({ contact }).code, 'INVALID');
  assert.equal(app.join({ nomPrenom: ' ' }).code, 'INVALID');
  assert.equal(app.join({ token: 'x' }).code, 'INVALID');
  assert.equal(app.clients.length, 0);
});

test('tombola à chaque coupe dès la 5e, cadeau à 10, puis nouvelle carte', () => {
  const app = service();
  const { token, scanCode: id } = app.join();
  assert.equal(app.staff('gift', { id }).ok, false);
  for (let n = 1; n <= 10; n++) {
    assert.equal(app.staff('stamp', { id }).client.stamps, n);
    assert.equal(app.card(token).pendingDraws.length, Math.max(n - 4, 0));
    app.wait(DAY);
  }
  assert.equal(app.staff('stamp', { id }).code, 'CARD_FULL');
  const visitId = randomUUID();
  assert.equal(app.staff('gift', { id, visitId }).client.stamps, 0);
  assert.equal(app.staff('gift', { id, visitId }).ok, true);
  assert.equal(app.staff('gift', { id }).ok, false);
  const card = app.card(token);
  assert.equal(card.cardNumber, 2);
  assert.equal(card.pendingDraws.length, 6);
  assert.equal(app.staff('stamp', { id }).client.stamps, 1);
  assert.equal(app.clients[0][5], 11);
  assert.equal(app.visits.filter(row => row[12] === 'Cadeau').length, 1);
});

test('double appui compté une fois, deuxième coupe du jour seulement après confirmation', () => {
  const app = service();
  const { scanCode: id } = app.join();
  const visitId = randomUUID();
  app.staff('stamp', { id, visitId });
  assert.equal(app.staff('stamp', { id, visitId }).client.stamps, 1);
  assert.equal(app.staff('stamp', { id }).code, 'ALREADY_TODAY');
  assert.equal(app.staff('stamp', { id, confirm: true }).client.stamps, 2);
  assert.equal(app.visits[0][13], 'Moussa');
});

test('sans code coiffeur valable, aucune action n’est possible', () => {
  const app = service();
  const { token, scanCode: id } = app.join();
  for (const staffCode of ['', null, '1234', 'mauvais-code', CODE]) {
    for (const action of ['staff', 'search', 'client', 'link', 'stamp', 'gift', 'prize']) {
      assert.equal(app.staff(action, { id, staffCode, query: 'yao' }).code, 'WRONG_STAFF_CODE');
    }
  }
  assert.equal(app.card(token).stamps, 0);
});

test('recherche par nom ou numéro et réouverture de la carte', () => {
  const app = service();
  const { token, scanCode: id } = app.join();
  for (const query of ['kouas', '07 00 00 00 01', '0001']) assert.equal(app.staff('search', { query }).results[0]?.id, id, query);
  for (const query of ['', 'ya', 'zzz']) assert.deepEqual(app.staff('search', { query }).results, []);
  assert.equal(JSON.stringify(app.staff('client', { id })).includes(token), false);
  assert.equal(app.staff('link', { id }).token, token);
  assert.equal(app.staff('client', { id: '' }).ok, false);
  assert.equal(app.staff('client', { id: 'inconnu' }).ok, false);
});

test('le lot est caché avant grattage, puis remis une seule fois', () => {
  const { app, token, id } = withCuts(5, 0.01);
  const card = app.card(token);
  assert.equal(JSON.stringify(card).includes('BFT-'), false);
  assert.deepEqual(app.staff('client', { id }).client.prizes, []);
  const code = app.visits[4][9];
  assert.equal(app.staff('prize', { id, code }).ok, false);
  const [visitId] = card.pendingDraws;
  assert.equal(app.request({ action: 'reveal', token, visitId }).rewardId, 1);
  assert.equal(app.request({ action: 'reveal', token, visitId }).codePromo, code);
  assert.deepEqual(app.staff('client', { id }).client.prizes, [{ title: 'Coupe gratuite', code }]);
  assert.deepEqual(app.staff('prize', { id, code }).client.prizes, []);
  assert.equal(app.staff('prize', { id, code }).ok, false);
  assert.equal(app.staff('prize', { id, code: '' }).ok, false);
  assert.equal(app.visits[4][14], 'Moussa');
  assert.equal(app.context.consumePrizeCode(code), 'Ce code a déjà été utilisé.');
});

test('chaque lot reste atteignable et le taux de gain est de 20 %', () => {
  for (const [draw, prize] of [[0, 1], [0.05, 2], [0.09, 3], [0.13, 4], [0.1999, 5], [0.2, 0]]) assert.equal(withCuts(5, draw).app.visits[4][7], prize);
});

test('un client ne peut pas gratter la tombola d’un autre', () => {
  const { app, token } = withCuts(5);
  const other = app.join({ contact: '0500000002' });
  assert.equal(app.request({ action: 'reveal', token: other.token, visitId: app.card(token).pendingDraws[0] }).ok, false);
  assert.equal(app.card('').code, 'CARD_NOT_FOUND');
});

test('l’API refuse une action inconnue et signale une configuration absente', async () => {
  await assert.rejects(forwardLoyalty({ action: 'card' }, ''), { code: 'WEBHOOK_MISSING' });
  await assert.rejects(forwardLoyalty({ action: 'autre' }, 'https://script.google.com/macros/s/x/exec'));
});
