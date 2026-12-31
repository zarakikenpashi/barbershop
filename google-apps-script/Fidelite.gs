// Carte de fidélité et tombola. À installer dans un Google Sheets distinct de celui du jeu (voir INSTALLATION-FIDELITE.md).
const CLIENTS_SHEET = 'Clients fidélité';
const VISITS_SHEET = 'Visites';
const SETTINGS_SHEET = 'Réglages';
const TIMEZONE = 'Africa/Abidjan';

// Règles faciles à changer.
const CARD_SIZE = 10; // cases sur une carte
const VISITS_BEFORE_DRAW = 4; // coupes à valider avant la tombola : elle s’ouvre à la suivante
const WIN_RATE = 0.2; // une chance sur cinq, comme le jeu
const SALON_RADIUS = 150; // mètres autour du salon
const MAX_ACCURACY = 200; // au-delà, la position est trop imprécise pour confirmer la visite

const PRIZES = ['Aucun lot', 'Coupe gratuite', '30% de réduction', 'Pigmentation offerte', '20% de réduction', '10% de réduction'];
const CLIENT_HEADERS = ['Inscrit le', 'Nom', 'WhatsApp', 'Tampons', 'Carte n°', 'Coupes au total', 'Dernière coupe', 'Jeton', 'Offres WhatsApp', 'Accord offres le'];
const VISIT_HEADERS = ['Date', 'Nom', 'WhatsApp', 'Tampon', 'Carte n°', 'Visite', 'Tombola', 'Lot ID', 'Lot', 'Code', 'Gratté le', 'Code utilisé le', 'Position'];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Fidélité Beaufort')
    .addItem('Vérifier / utiliser un code cadeau', 'redeemPrizeCode').addToUi();
}

function setupFidelite() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const props = PropertiesService.getScriptProperties();
  props.setProperty('SPREADSHEET_ID', book.getId());
  [[CLIENTS_SHEET, CLIENT_HEADERS], [VISITS_SHEET, VISIT_HEADERS]].forEach(function (item) {
    const sheet = book.getSheetByName(item[0]) || book.insertSheet(item[0]);
    sheet.getRange(1, 1, 1, item[1].length).setValues([item[1]]).setBackground('#ffcc00').setFontWeight('bold');
    sheet.setFrozenRows(1);
    sheet.getRange('C:C').setNumberFormat('@');
  });
  if (!book.getSheetByName(SETTINGS_SHEET)) {
    const settings = book.insertSheet(SETTINGS_SHEET);
    settings.getRange('A1:B2').setNumberFormat('@').setValues([
      ['Code du QR imprimé', Utilities.getUuid().replace(/-/g, '').slice(0, 10)],
      ['Position du salon (latitude, longitude)', ''],
    ]);
    settings.autoResizeColumns(1, 2);
  }
  onOpen();
}

function dayKey(date) {
  return Utilities.formatDate(date, TIMEZONE, 'yyyy-MM-dd');
}

function readSettings() {
  const values = openSheet(SETTINGS_SHEET).getRange(1, 2, 2, 1).getValues();
  const position = String(values[1][0]).match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
  return {
    printCode: String(values[0][0]).trim(),
    position: position ? { latitude: Number(position[1]), longitude: Number(position[2]) } : null,
  };
}

function distanceInMeters(a, b) {
  const radians = Math.PI / 180;
  const x = (b.longitude - a.longitude) * radians * Math.cos((a.latitude + b.latitude) / 2 * radians);
  const y = (b.latitude - a.latitude) * radians;
  return Math.sqrt(x * x + y * y) * 6371000;
}

// Seul le résultat est noté dans la feuille, jamais la position du client.
function checkPosition(salon, position) {
  if (!salon) return 'Salon non réglé';
  if (!position || ![position.latitude, position.longitude, position.accuracy].every(Number.isFinite)) return 'Non partagée';
  if (distanceInMeters(salon, position) - position.accuracy > SALON_RADIUS) return 'Loin';
  return position.accuracy > MAX_ACCURACY ? 'Imprécise' : 'Confirmée';
}

function jsonResult(value) {
  return ContentService.createTextOutput(JSON.stringify(Object.assign({ version: 2 }, value)))
    .setMimeType(ContentService.MimeType.JSON);
}

function refuse(code, message) {
  return jsonResult({ ok: false, code: code, message: message });
}

function doGet() {
  try {
    openSheet(CLIENTS_SHEET);
    openSheet(VISITS_SHEET);
    if (!readSettings().printCode) throw new Error('Code du QR imprimé manquant.');
    return jsonResult({ ok: true, revision: 'fidelite-v1' });
  } catch {
    return refuse('SETUP_REQUIRED', 'La carte de fidélité n’est pas encore configurée. Merci de prévenir le salon.');
  }
}

function openSheet(name) {
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  const sheet = id && SpreadsheetApp.openById(id).getSheetByName(name);
  if (!sheet) throw new Error('Exécuter setupFidelite avant le déploiement.');
  return sheet;
}

function readRows(sheet, width) {
  return sheet.getLastRow() < 2 ? [] : sheet.getRange(2, 1, sheet.getLastRow() - 1, width).getValues();
}

function safeText(value) {
  const text = String(value == null ? '' : value).slice(0, 200);
  return /^[=+\-@\s]/.test(text) ? "'" + text : text;
}

// Formats locaux, +225 et 00225 identiques. Renvoie '' si le numéro n’est pas valable.
function normalizePhone(value) {
  const raw = String(value || '').trim();
  if (!/^\+?[0-9\s().\-]+$/.test(raw)) return '';
  let digits = raw.replace(/\D/g, '');
  if (digits.indexOf('00') === 0) digits = digits.slice(2);
  if (digits.length === 10 && digits[0] === '0' && raw[0] !== '+') digits = '225' + digits;
  if (digits.indexOf('225') === 0) return digits.length === 13 ? digits : '';
  return /^[1-9]\d{9,14}$/.test(digits) ? digits : '';
}

function cardResult(client, visits, extra) {
  const mine = visits.filter(function (row) { return String(row[2]) === String(client[2]); });
  return jsonResult(Object.assign({
    ok: true,
    token: client[7],
    firstName: String(client[1]).replace(/^'/, '').split(/\s+/)[0],
    stamps: Number(client[3]),
    cardNumber: Number(client[4]),
    cardSize: CARD_SIZE,
    visitsBeforeDraw: VISITS_BEFORE_DRAW,
    // Tombolas gagnées par une coupe mais pas encore grattées.
    pendingDraws: mine.filter(function (row) { return row[6] === 'Oui' && !row[10]; }).map(function (row) { return row[5]; }),
    prizes: mine.filter(function (row) { return Number(row[7]) > 0 && row[10] && !row[11]; })
      .map(function (row) { return { rewardId: Number(row[7]), code: row[9] }; }),
  }, extra || {}));
}

function newPrizeCode(visits) {
  let code;
  do {
    code = 'BFT-' + Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase();
  } while (visits.some(function (row) { return row[9] === code; }));
  return code;
}

function addVisit(data) {
  if (!/^[a-f0-9-]{36}$/i.test(String(data.visitId || ''))) return refuse('INVALID', 'Demande invalide.');
  const clientsSheet = openSheet(CLIENTS_SHEET);
  const visitsSheet = openSheet(VISITS_SHEET);
  const clients = readRows(clientsSheet, CLIENT_HEADERS.length);
  const visits = readRows(visitsSheet, VISIT_HEADERS.length);
  const now = new Date();

  let phone = '';
  let index = -1;
  if (data.token) {
    index = clients.findIndex(function (row) { return row[7] === data.token; });
    if (index === -1) return refuse('CARD_NOT_FOUND', 'Carte introuvable. Saisis ton nom et ton numéro.');
    phone = String(clients[index][2]);
  } else {
    phone = normalizePhone(data.contact);
    if (!phone) return refuse('INVALID', 'Saisis un numéro WhatsApp valide, par exemple 07 00 00 00 00.');
    index = clients.findIndex(function (row) { return String(row[2]) === phone; });
  }

  // Une demande répétée après une coupure réseau ne compte pas deux fois.
  const repeated = visits.find(function (row) { return row[5] === data.visitId; });
  if (repeated && index !== -1 && String(repeated[2]) === phone) return cardResult(clients[index], visits, { added: true, positionConfirmed: repeated[12] === 'Confirmée' });
  if (repeated) return refuse('INVALID', 'Demande invalide.');
  const settings = readSettings();
  if (!settings.printCode || data.code !== settings.printCode) return refuse('WRONG_QR', 'Ce QR code n’est plus valable. Scanne celui affiché au salon.');

  if (index !== -1 && clients[index][6] && dayKey(new Date(clients[index][6])) === dayKey(now)) {
    return cardResult(clients[index], visits, { added: false });
  }
  const position = checkPosition(settings.position, data.position);
  if (position === 'Loin') return refuse('TOO_FAR', 'Tu sembles loin du salon. Réessaie sur place, juste après ta coupe.');

  if (index === -1) {
    const name = String(data.nomPrenom || '').trim().replace(/\s+/g, ' ');
    if (name.length < 2 || name.length > 80) return refuse('INVALID', 'Saisis ton nom.');
    const consent = data.marketingConsent === true;
    clients.push([now, safeText(name), phone, 0, 1, 0, '', Utilities.getUuid(), consent ? 'Oui' : 'Non', consent ? now : '']);
    index = clients.length - 1;
  }

  const client = clients[index];
  // Une carte pleine laisse place à une nouvelle à la coupe suivante.
  if (Number(client[3]) >= CARD_SIZE) {
    client[3] = 0;
    client[4] = Number(client[4]) + 1;
  }
  client[3] = Number(client[3]) + 1;
  client[5] = Number(client[5]) + 1;
  client[6] = now;

  const hasDraw = client[3] > VISITS_BEFORE_DRAW;
  // Le lot est tiré ici, une seule fois : gratter ne fait que le révéler.
  const draw = hasDraw ? Math.random() : 1;
  const prizeId = draw < WIN_RATE ? Math.floor(draw / WIN_RATE * (PRIZES.length - 1)) + 1 : 0;
  const visit = [now, client[1], phone, client[3], client[4], data.visitId, hasDraw ? 'Oui' : 'Non',
    hasDraw ? prizeId : '', hasDraw ? PRIZES[prizeId] : '', prizeId ? newPrizeCode(visits) : '', '', '', position];
  visitsSheet.appendRow(visit);
  clientsSheet.getRange(index + 2, 1, 1, CLIENT_HEADERS.length).setValues([client]);
  visits.push(visit);
  return cardResult(client, visits, { added: true, positionConfirmed: position === 'Confirmée' });
}

function readCard(data) {
  const client = readRows(openSheet(CLIENTS_SHEET), CLIENT_HEADERS.length).find(function (row) { return data.token && row[7] === data.token; });
  if (!client) return refuse('CARD_NOT_FOUND', 'Carte introuvable. Saisis ton nom et ton numéro.');
  return cardResult(client, readRows(openSheet(VISITS_SHEET), VISIT_HEADERS.length));
}

function revealDraw(data) {
  const client = readRows(openSheet(CLIENTS_SHEET), CLIENT_HEADERS.length).find(function (row) { return data.token && row[7] === data.token; });
  if (!client) return refuse('CARD_NOT_FOUND', 'Carte introuvable. Saisis ton nom et ton numéro.');
  const sheet = openSheet(VISITS_SHEET);
  const visits = readRows(sheet, VISIT_HEADERS.length);
  const index = visits.findIndex(function (row) { return row[5] === data.visitId && String(row[2]) === String(client[2]) && row[6] === 'Oui'; });
  if (index === -1) return refuse('INVALID', 'Tombola introuvable.');
  if (!visits[index][10]) {
    visits[index][10] = new Date();
    sheet.getRange(index + 2, 11).setValue(visits[index][10]);
  }
  return cardResult(client, visits, { rewardId: Number(visits[index][7]), codePromo: String(visits[index][9] || '') });
}

function doPost(event) {
  const lock = LockService.getScriptLock();
  try {
    const data = JSON.parse(event.postData.contents);
    if (data.action === 'card') return readCard(data);
    if (data.action !== 'visit' && data.action !== 'reveal') return refuse('INVALID', 'Demande invalide.');
    lock.waitLock(30000);
    return data.action === 'visit' ? addVisit(data) : revealDraw(data);
  } catch (error) {
    console.error(error);
    return refuse('ERROR', 'Enregistrement impossible. Réessaie dans un instant ou signale-le au salon.');
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

function findPrize(code) {
  const sheet = openSheet(VISITS_SHEET);
  const rows = readRows(sheet, VISIT_HEADERS.length);
  const index = rows.findIndex(function (row) { return row[9] === code && row[10]; });
  return index === -1 ? null : { sheet: sheet, number: index + 2, values: rows[index], rows: rows };
}

// Résumé des coupes de la carte gagnante, à contrôler avant de remettre le lot.
function visitSummary(match) {
  const card = match.rows.filter(function (row) {
    return String(row[2]) === String(match.values[2]) && row[4] === match.values[4] && Number(row[3]) <= Number(match.values[3]);
  });
  const doubtful = card.filter(function (row) { return row[12] !== 'Confirmée'; });
  return card.length + ' coupes enregistrées, dont ' + doubtful.length + ' sans position confirmée'
    + (doubtful.length ? ' : ' + doubtful.map(function (row) { return Utilities.formatDate(new Date(row[0]), TIMEZONE, 'dd/MM/yyyy'); }).join(', ') : '') + '.';
}

function consumePrizeCode(code) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const match = findPrize(code);
    if (!match) return 'Code invalide ou carte pas encore grattée.';
    if (match.values[11]) return 'Ce code a déjà été utilisé.';
    match.sheet.getRange(match.number, 12).setValue(new Date());
    return 'Code utilisé : ' + match.values[8];
  } finally { lock.releaseLock(); }
}

function redeemPrizeCode() {
  const ui = SpreadsheetApp.getUi();
  const input = ui.prompt('Code cadeau', 'Saisis le code présenté par le client.', ui.ButtonSet.OK_CANCEL);
  if (input.getSelectedButton() !== ui.Button.OK) return;
  const code = input.getResponseText().trim().toUpperCase();
  const match = findPrize(code);
  if (!match) { ui.alert('Code invalide ou carte pas encore grattée.'); return; }
  if (match.values[11]) { ui.alert('Ce code a déjà été utilisé.'); return; }
  const decision = ui.alert('Code valide : ' + match.values[8], 'Client : ' + match.values[1] + '\nWhatsApp : ' + match.values[2] + '\n' + visitSummary(match) + '\n\nUtiliser ce code maintenant ?', ui.ButtonSet.YES_NO);
  if (decision === ui.Button.YES) ui.alert(consumePrizeCode(code));
}
