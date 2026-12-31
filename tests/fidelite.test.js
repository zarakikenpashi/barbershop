import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import { forwardLoyalty } from '../api/fidelite.js';

const script = readFileSync(new URL('../google-apps-script/Fidelite.gs', import.meta.url), 'utf8');
const CODE = 'abc123def4';
const DAY = 24 * 60 * 60000;
// Position fictive.
const SALON = { latitude: 5.35, longitude: -4, accuracy: 20 };

function service(salon = '5.35, -4.0') {
  const sheets = { 'Clients fidélité': [], Visites: [] };
  const settings = { getRange: () => ({ getValues: () => [[CODE], [salon]] }) };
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
    visit: async (extra = {}) => request({ action: 'visit', visitId: randomUUID(), code: CODE, position: SALON, nomPrenom: 'Yao Kouassi', contact: '07 00 00 00 01', ...extra }),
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

test('un ancien QR code est refusé sans rien enregistrer', async () => {
  const app = service();
  for (const code of ['autre', '', undefined]) assert.equal((await app.visit({ code })).code, 'WRONG_QR');
  assert.equal(app.clients.length, 0);
  assert.equal(app.visits.length, 0);
});

test('position : loin refusé, refus ou imprécision acceptés mais signalés', async () => {
  const km = 1 / 111;
  const cases = [
    [SALON, 'Confirmée'],
    [{ ...SALON, latitude: 5.35 + 0.1 * km }, 'Confirmée'],
    [{ ...SALON, latitude: 5.35 + 2 * km }, null],
    [{ ...SALON, longitude: -4 + 2 * km }, null],
    [{ ...SALON, latitude: 5.35 + 2 * km, accuracy: 3000 }, 'Imprécise'],
    [null, 'Non partagée'],
    [{ latitude: 'x', longitude: null }, 'Non partagée'],
  ];
  for (const [position, expected] of cases) {
    const app = service();
    const result = await app.visit({ position });
    if (expected) {
      assert.equal(app.visits[0][12], expected);
      assert.equal(result.positionConfirmed, expected === 'Confirmée');
      assert.equal(JSON.stringify([app.visits, app.clients]).includes('5.35'), false);
    } else {
      assert.equal(result.code, 'TOO_FAR');
      assert.equal(app.clients.length, 0);
    }
  }
  const unset = service('');
  await unset.visit();
  assert.equal(unset.visits[0][12], 'Salon non réglé');
});

test('une demande répétée après coupure réseau ne compte pas deux fois', async () => {
  const app = service();
  const payload = { action: 'visit', visitId: randomUUID(), code: CODE, position: SALON, nomPrenom: 'Yao', contact: '0700000001' };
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
  assert.equal(app.context.visitSummary(app.context.findPrize(code)), '5 coupes enregistrées, dont 0 sans position confirmée.');
  app.visits[1][12] = 'Non partagée';
  assert.match(app.context.visitSummary(app.context.findPrize(code)), /dont 1 sans position confirmée : 2027-01-05\.$/);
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

test('l’API refuse une action inconnue', async () => {
  await assert.rejects(forwardLoyalty({ action: 'card' }, ''), { code: 'WEBHOOK_MISSING' });
  await assert.rejects(forwardLoyalty({ action: 'autre' }, 'https://script.google.com/macros/s/x/exec'));
});
