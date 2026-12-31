import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import { forwardLoyalty } from '../api/fidelite.js';
import { cleanKey, screenCode } from '../src/screenCode.js';

const script = readFileSync(new URL('../google-apps-script/Fidelite.gs', import.meta.url), 'utf8');
const KEY = 'ABCD1234EFGH5678IJKL';
const MINUTE = 60000;
const DAY = 24 * 60 * MINUTE;

function service() {
  const sheets = { 'Clients fidélité': [], Visites: [] };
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
    PropertiesService: { getScriptProperties: () => ({ getProperty: key => ({ SPREADSHEET_ID: 'x', SCREEN_KEY: KEY })[key] || null }) },
    SpreadsheetApp: { openById: () => ({ getSheetByName: name => sheets[name] && sheet(sheets[name]) }) },
    LockService: { getScriptLock: () => ({ waitLock: () => { locked = true; }, hasLock: () => locked, releaseLock: () => { locked = false; } }) },
    Utilities: {
      getUuid: randomUUID,
      formatDate: date => date.toISOString().slice(0, 10),
      computeHmacSha256Signature: (value, key) => [...createHmac('sha256', key).update(value).digest()].map(byte => (byte > 127 ? byte - 256 : byte)),
    },
    ContentService: { createTextOutput: text => ({ setMimeType: () => text }), MimeType: { JSON: 'json' } },
    console: { error() {} },
  });
  vm.runInContext(script, context);
  const request = data => JSON.parse(context.doPost({ postData: { contents: JSON.stringify(data) } }));
  const code = async (age = 0) => screenCode(KEY, Math.floor(now / MINUTE) - age);
  return {
    clients: sheets['Clients fidélité'], visits: sheets.Visites, context, request, code,
    setDraw: value => { draw = value; },
    wait: ms => { now += ms; },
    visit: async (extra = {}) => request({ action: 'visit', visitId: randomUUID(), code: await code(), nomPrenom: 'Yao Kouassi', contact: '07 00 00 00 01', ...extra }),
  };
}

test('un tampon par coupe, puis tombola à chaque coupe dès la 5e, puis nouvelle carte après 10', async () => {
  const app = service();
  for (let n = 1; n <= 11; n++) {
    const result = await app.visit();
    assert.equal(result.ok, true, result.message);
    assert.equal(result.stamps, n === 11 ? 1 : n);
    assert.equal(result.cardNumber, n === 11 ? 2 : 1);
    assert.equal(result.pendingDraws.length, Math.min(Math.max(n - 4, 0), 6));
    app.wait(DAY);
  }
  assert.equal(app.clients.length, 1);
  assert.equal(app.clients[0][5], 11);
});

test('un seul tampon par jour et par numéro, quel que soit le format du numéro', async () => {
  const app = service();
  const first = await app.visit();
  const second = await app.visit({ contact: '+225 07 00 00 00 01' });
  assert.equal(first.added, true);
  assert.equal(second.added, false);
  assert.equal(second.stamps, 1);
  assert.equal((await app.visit({ contact: '05 00 00 00 02' })).stamps, 1);
  assert.equal(app.clients.length, 2);
});

test('le QR code expire et un code inventé est refusé sans rien enregistrer', async () => {
  const app = service();
  const old = await app.code();
  app.wait(9 * MINUTE);
  assert.equal((await app.visit({ code: old })).ok, true);
  app.wait(DAY);
  assert.equal((await app.visit({ code: old })).code, 'EXPIRED_CODE');
  assert.equal((await app.visit({ code: '000000000000' })).code, 'EXPIRED_CODE');
  assert.equal((await app.visit({ code: undefined })).code, 'EXPIRED_CODE');
  assert.equal(app.visits.length, 1);
  assert.equal(app.request({ action: 'screen', code: 'x' }).code, 'WRONG_KEY');
  assert.equal(app.request({ action: 'screen', code: await app.code() }).ok, true);
});

test('une demande répétée après coupure réseau ne compte pas deux fois', async () => {
  const app = service();
  const payload = { action: 'visit', visitId: randomUUID(), code: await app.code(), nomPrenom: 'Yao', contact: '0700000001' };
  const first = app.request(payload);
  app.wait(DAY);
  assert.deepEqual(app.request(payload), first);
  assert.equal(app.visits.length, 1);
});

test('le lot est tiré une fois, caché avant grattage, puis utilisable une seule fois', async () => {
  const app = service();
  let card;
  for (let n = 1; n <= 5; n++) { app.setDraw(n === 5 ? 0.01 : 0.99); card = await app.visit(); app.wait(DAY); }
  const { token, pendingDraws: [visitId] } = card;
  assert.deepEqual(card.prizes, []);
  assert.equal(JSON.stringify(card).includes('BFT-'), false);
  const code = app.visits[4][9];
  assert.equal(app.context.consumePrizeCode(code), 'Code invalide ou carte pas encore grattée.');
  const won = app.request({ action: 'reveal', token, visitId });
  assert.equal(won.rewardId, 1);
  assert.equal(won.codePromo, code);
  assert.deepEqual(won.pendingDraws, []);
  assert.equal(app.request({ action: 'reveal', token, visitId }).codePromo, code);
  assert.equal(app.request({ action: 'card', token }).prizes.length, 1);
  assert.equal(app.context.consumePrizeCode(code), 'Code utilisé : Coupe gratuite');
  assert.equal(app.context.consumePrizeCode(code), 'Ce code a déjà été utilisé.');
  assert.deepEqual(app.request({ action: 'card', token }).prizes, []);
});

test('chaque lot reste atteignable et le taux de gain est de 20 %', async () => {
  for (const [draw, prize] of [[0, 1], [0.05, 2], [0.09, 3], [0.13, 4], [0.1999, 5], [0.2, 0]]) {
    const app = service();
    app.setDraw(draw);
    for (let n = 1; n <= 5; n++) { await app.visit(); app.wait(DAY); }
    assert.equal(app.visits[4][7], prize);
  }
});

test('un jeton inconnu, un tirage d’un autre client et un numéro invalide sont refusés', async () => {
  const app = service();
  let card;
  for (let n = 1; n <= 5; n++) { card = await app.visit(); app.wait(DAY); }
  const other = await app.visit({ contact: '0500000002' });
  assert.equal(app.request({ action: 'reveal', token: other.token, visitId: card.pendingDraws[0] }).ok, false);
  assert.equal(app.request({ action: 'card', token: '' }).code, 'CARD_NOT_FOUND');
  assert.equal((await app.visit({ token: 'inconnu' })).code, 'CARD_NOT_FOUND');
  for (const contact of ['88405840', '22588405840', 'abc', '=1+1']) assert.equal((await app.visit({ contact })).code, 'INVALID');
});

test('la clé est acceptée avec ses tirets et l’API refuse une action inconnue', async () => {
  assert.equal(cleanKey('abcd-1234 EFGH-5678-ijkl'), KEY);
  await assert.rejects(forwardLoyalty({ action: 'card' }, ''), { code: 'WEBHOOK_MISSING' });
  await assert.rejects(forwardLoyalty({ action: 'autre' }, 'https://script.google.com/macros/s/x/exec'));
});
