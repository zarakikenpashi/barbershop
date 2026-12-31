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
    scan: (extra = {}) => request({ action: 'visit', visitId: randomUUID(), code: CODE, nomPrenom: 'Yao Kouassi', contact: '07 00 00 00 01', ...extra }),
    waiting: () => request({ action: 'staff', staffCode: STAFF }).waiting,
    decide: (visitId, approve = true, staffCode = STAFF) => request({ action: 'decide', staffCode, visitId, approve }),
    // Une coupe complète : scan, validation, puis lecture de la carte.
    cut(extra) {
      const scanned = this.scan(extra);
      this.decide(this.waiting().at(-1).visitId);
      return request({ action: 'card', token: scanned.token });
    },
  };
}

test('le scan attend le coiffeur : ni tampon, ni tombola avant validation', () => {
  const app = service();
  for (let n = 1; n <= 4; n++) { app.cut(); app.wait(DAY); }
  app.setDraw(0.01);
  const scanned = app.scan();
  assert.equal(scanned.today, 'waiting');
  assert.equal(scanned.stamps, 4);
  assert.deepEqual(scanned.pendingDraws, []);
  assert.equal(app.visits[4][9], '');
  const [item] = app.waiting();
  assert.deepEqual({ ...item, visitId: '', time: '' }, { visitId: '', name: 'Yao Kouassi', phoneEnd: '0001', time: '', nextStamp: 5, cardSize: 10 });
  assert.deepEqual(app.decide(item.visitId).waiting, []);
  const card = app.request({ action: 'card', token: scanned.token });
  assert.equal(card.today, 'validated');
  assert.equal(card.stamps, 5);
  assert.equal(card.pendingDraws.length, 1);
  assert.equal(app.visits[4][13], 'Moussa');
});

test('un double appui ne donne pas deux tampons, un refus n’en donne aucun et permet de rescanner', () => {
  const app = service();
  const { token } = app.scan();
  const [{ visitId }] = app.waiting();
  app.decide(visitId);
  app.decide(visitId);
  app.decide(visitId, false);
  assert.equal(app.request({ action: 'card', token }).stamps, 1);
  app.wait(DAY);
  app.scan();
  app.decide(app.waiting()[0].visitId, false);
  assert.equal(app.request({ action: 'card', token }).today, 'refused');
  assert.equal(app.scan().today, 'waiting');
  assert.equal(app.waiting().length, 1);
});

test('sans code coiffeur valable, rien n’est visible ni validé', () => {
  const app = service();
  const { token } = app.scan();
  const [{ visitId }] = app.waiting();
  for (const staffCode of ['', null, '1234', 'mauvais-code', CODE]) {
    assert.equal(app.request({ action: 'staff', staffCode }).code, 'WRONG_STAFF_CODE');
    assert.equal(app.decide(visitId, true, staffCode).code, 'WRONG_STAFF_CODE');
    assert.equal(app.request({ action: 'prize', staffCode, code: 'x' }).code, 'WRONG_STAFF_CODE');
  }
  assert.equal(app.request({ action: 'card', token }).stamps, 0);
});

test('une demande oubliée disparaît le lendemain et ne bloque pas la suivante', () => {
  const app = service();
  app.scan();
  const [{ visitId }] = app.waiting();
  app.wait(DAY);
  assert.deepEqual(app.waiting(), []);
  app.decide(visitId);
  assert.equal(app.clients[0][3], 0);
  assert.equal(app.scan().today, 'waiting');
  assert.equal(app.waiting().length, 1);
});

test('tombola à chaque coupe dès la 5e, puis nouvelle carte après 10', () => {
  const app = service();
  for (let n = 1; n <= 11; n++) {
    const card = app.cut();
    assert.equal(card.stamps, n === 11 ? 1 : n);
    assert.equal(card.cardNumber, n === 11 ? 2 : 1);
    assert.equal(card.pendingDraws.length, Math.min(Math.max(n - 4, 0), 6));
    app.wait(DAY);
  }
  assert.equal(app.clients.length, 1);
  assert.equal(app.clients[0][5], 11);
});

test('une seule coupe par jour et par numéro, quel que soit le format du numéro', () => {
  const app = service();
  app.scan();
  app.scan({ contact: '+225 07 00 00 00 01' });
  assert.equal(app.waiting().length, 1);
  app.decide(app.waiting()[0].visitId);
  assert.equal(app.scan().today, 'validated');
  assert.equal(app.visits.length, 1);
  app.scan({ contact: '05 00 00 00 02' });
  assert.equal(app.clients.length, 2);
});

test('un ancien QR code est refusé et une demande répétée ne compte qu’une fois', () => {
  const app = service();
  for (const code of ['autre', '', undefined]) assert.equal(app.scan({ code }).code, 'WRONG_QR');
  assert.equal(app.clients.length, 0);
  const visitId = randomUUID();
  const first = app.scan({ visitId });
  assert.deepEqual(app.scan({ visitId }), first);
  assert.equal(app.visits.length, 1);
});

test('le lot est caché avant grattage, puis remis une seule fois par le coiffeur', () => {
  const app = service();
  let card;
  for (let n = 1; n <= 5; n++) { app.setDraw(n === 5 ? 0.01 : 0.99); card = app.cut(); app.wait(DAY); }
  const { token, pendingDraws: [visitId] } = card;
  assert.equal(JSON.stringify(card).includes('BFT-'), false);
  const code = app.visits[4][9];
  const prize = confirm => app.request({ action: 'prize', staffCode: STAFF, code: code.toLowerCase(), confirm });
  assert.equal(prize(true).ok, false);
  const won = app.request({ action: 'reveal', token, visitId });
  assert.equal(won.rewardId, 1);
  assert.equal(won.codePromo, code);
  assert.equal(app.request({ action: 'reveal', token, visitId }).codePromo, code);
  assert.equal(app.request({ action: 'card', token }).prizes.length, 1);
  assert.equal(prize(false).prize, 'Coupe gratuite');
  assert.equal(prize(false).used, false);
  assert.equal(prize(true).used, true);
  assert.equal(prize(true).ok, false);
  assert.equal(app.visits[4][14], 'Moussa');
  assert.equal(app.context.consumePrizeCode(code), 'Ce code a déjà été utilisé.');
  assert.deepEqual(app.request({ action: 'card', token }).prizes, []);
});

test('chaque lot reste atteignable et le taux de gain est de 20 %', () => {
  for (const [draw, prize] of [[0, 1], [0.05, 2], [0.09, 3], [0.13, 4], [0.1999, 5], [0.2, 0]]) {
    const app = service();
    app.setDraw(draw);
    for (let n = 1; n <= 5; n++) { app.cut(); app.wait(DAY); }
    assert.equal(app.visits[4][7], prize);
  }
});

test('un jeton inconnu, le tirage d’un autre client et un numéro invalide sont refusés', () => {
  const app = service();
  let card;
  for (let n = 1; n <= 5; n++) { card = app.cut(); app.wait(DAY); }
  const other = app.scan({ contact: '0500000002' });
  assert.equal(app.request({ action: 'reveal', token: other.token, visitId: card.pendingDraws[0] }).ok, false);
  assert.equal(app.request({ action: 'card', token: '' }).code, 'CARD_NOT_FOUND');
  assert.equal(app.scan({ token: 'inconnu' }).code, 'CARD_NOT_FOUND');
  for (const contact of ['88405840', '22588405840', 'abc', '=1+1']) assert.equal(app.scan({ contact }).code, 'INVALID');
});

test('l’API refuse une action inconnue et signale une configuration absente', async () => {
  await assert.rejects(forwardLoyalty({ action: 'card' }, ''), { code: 'WEBHOOK_MISSING' });
  await assert.rejects(forwardLoyalty({ action: 'autre' }, 'https://script.google.com/macros/s/x/exec'));
});
