// Carte de fidélité et tombola. À installer dans un Google Sheets distinct de celui du jeu (voir INSTALLATION-FIDELITE.md).
const CLIENTS_SHEET = 'Clients fidélité';
const VISITS_SHEET = 'Visites';
const SETTINGS_SHEET = 'Réglages';
const TIMEZONE = 'Africa/Abidjan';

// Règles faciles à changer.
const CARD_SIZE = 10; // cases sur une carte
const FULL_CARD_GIFT = 'Coupe offerte'; // cadeau quand la carte est pleine
const VISITS_BEFORE_DRAW = 4; // coupes à valider avant la tombola : elle s’ouvre à la suivante
const WIN_RATE = 0.2; // une chance sur cinq, comme le jeu
const MIN_STAFF_CODE = 8; // caractères : un code plus court est ignoré

const PRIZES = ['Aucun lot', 'Coupe gratuite', '30% de réduction', 'Pigmentation offerte', '20% de réduction', '10% de réduction'];
const CLIENT_HEADERS = ['Inscrit le', 'Nom', 'WhatsApp', 'Tampons', 'Carte n°', 'Coupes au total', 'Dernière coupe', 'Jeton', 'Offres WhatsApp', 'Accord offres le', 'Code de carte'];
const VISIT_HEADERS = ['Date', 'Nom', 'WhatsApp', 'Tampon', 'Carte n°', 'Visite', 'Tombola', 'Lot ID', 'Lot', 'Code', 'Gratté le', 'Code utilisé le', 'Type', 'Coiffeur', 'Lot remis par'];
const CUT = 'Coupe';
const GIFT = 'Cadeau';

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
    settings.getRange('A:B').setNumberFormat('@');
    settings.getRange('A1:B4').setValues([
      ['Code du QR imprimé', Utilities.getUuid().replace(/-/g, '').slice(0, 10)],
      ['', ''],
      ['Coiffeur (une ligne chacun)', 'Code secret (8 caractères ou plus)'],
      ['Salon', Utilities.getUuid().replace(/-/g, '').slice(0, 10)],
    ]);
    settings.autoResizeColumns(1, 2);
  }
  onOpen();
}

function dayKey(date) {
  return Utilities.formatDate(date, TIMEZONE, 'yyyy-MM-dd');
}

function printCode() {
  return String(openSheet(SETTINGS_SHEET).getRange(1, 2).getValue()).trim();
}

// Nom du coiffeur à qui appartient ce code, ou '' si le code est inconnu.
function staffName(code) {
  const sheet = openSheet(SETTINGS_SHEET);
  const given = String(code || '').trim();
  if (given.length < MIN_STAFF_CODE || sheet.getLastRow() < 4) return '';
  const match = sheet.getRange(4, 1, sheet.getLastRow() - 3, 2).getValues()
    .find(function (row) { return String(row[1]).trim() === given; });
  return match ? String(match[0]).trim() || 'Salon' : '';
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
    if (!printCode()) throw new Error('Code du QR imprimé manquant.');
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

function visitsOf(client, visits) {
  return visits.filter(function (row) { return String(row[2]) === String(client[2]); });
}

function unusedPrizes(mine) {
  return mine.filter(function (row) { return Number(row[7]) > 0 && row[10] && !row[11]; });
}

// Ce que le client voit sur son téléphone.
function cardResult(client, visits, extra) {
  const mine = visitsOf(client, visits);
  return jsonResult(Object.assign({
    ok: true,
    token: client[7],
    scanCode: client[10],
    name: String(client[1]).replace(/^'/, ''),
    stamps: Number(client[3]),
    cardNumber: Number(client[4]),
    cardSize: CARD_SIZE,
    visitsBeforeDraw: VISITS_BEFORE_DRAW,
    gift: FULL_CARD_GIFT,
    // Tombolas gagnées par une coupe mais pas encore grattées.
    pendingDraws: mine.filter(function (row) { return row[6] === 'Oui' && !row[10]; }).map(function (row) { return row[5]; }),
    prizes: unusedPrizes(mine).map(function (row) { return { rewardId: Number(row[7]), code: row[9] }; }),
  }, extra || {}));
}

// Ce que le coiffeur voit après le scan. Le jeton privé de la carte n’y figure pas.
function staffView(client, visits) {
  const mine = visitsOf(client, visits);
  const last = mine.filter(function (row) { return row[12] === CUT; }).pop();
  return {
    id: client[10],
    name: String(client[1]).replace(/^'/, ''),
    phoneEnd: String(client[2]).slice(-4),
    stamps: Number(client[3]),
    cardNumber: Number(client[4]),
    cardSize: CARD_SIZE,
    gift: FULL_CARD_GIFT,
    lastVisit: last ? Utilities.formatDate(new Date(last[0]), TIMEZONE, 'dd/MM/yyyy') : '',
    prizes: unusedPrizes(mine).map(function (row) { return { title: row[8], code: row[9] }; }),
  };
}

function newPrizeCode(visits) {
  let code;
  do {
    code = 'BFT-' + Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase();
  } while (visits.some(function (row) { return row[9] === code; }));
  return code;
}

// Inscription, une seule fois. L’identifiant choisi par le téléphone devient le lien privé de la carte.
function join(data) {
  if (!/^[a-f0-9-]{36}$/i.test(String(data.token || ''))) return refuse('INVALID', 'Demande invalide.');
  const sheet = openSheet(CLIENTS_SHEET);
  const clients = readRows(sheet, CLIENT_HEADERS.length);
  const phone = normalizePhone(data.contact);
  const name = String(data.nomPrenom || '').trim().replace(/\s+/g, ' ');
  if (!phone) return refuse('INVALID', 'Saisis un numéro WhatsApp valide, par exemple 07 00 00 00 00.');
  if (name.length < 2 || name.length > 80) return refuse('INVALID', 'Saisis ton nom.');
  const existing = clients.find(function (row) { return String(row[2]) === phone || row[7] === data.token; });
  // Même demande répétée après une coupure réseau : on rend la carte déjà créée.
  if (existing && existing[7] === data.token) return cardResult(existing, readRows(openSheet(VISITS_SHEET), VISIT_HEADERS.length));
  const expected = printCode();
  if (!expected || data.code !== expected) return refuse('WRONG_QR', 'Ce QR code n’est plus valable. Scanne celui affiché au salon.');
  // Connaître un numéro ne suffit pas pour ouvrir la carte de quelqu’un.
  if (existing) return refuse('ALREADY_JOINED', 'Ce numéro a déjà une carte. Ton coiffeur peut te la rouvrir en un scan.');
  const now = new Date();
  const consent = data.marketingConsent === true;
  const client = [now, safeText(name), phone, 0, 1, 0, '', data.token, consent ? 'Oui' : 'Non', consent ? now : '', Utilities.getUuid().replace(/-/g, '').slice(0, 16)];
  sheet.appendRow(client);
  return cardResult(client, []);
}

function readCard(data) {
  const client = readRows(openSheet(CLIENTS_SHEET), CLIENT_HEADERS.length).find(function (row) { return data.token && row[7] === data.token; });
  if (!client) return refuse('CARD_NOT_FOUND', 'Carte introuvable. Demande à ton coiffeur de la rouvrir.');
  return cardResult(client, readRows(openSheet(VISITS_SHEET), VISIT_HEADERS.length));
}

function revealDraw(data) {
  const client = readRows(openSheet(CLIENTS_SHEET), CLIENT_HEADERS.length).find(function (row) { return data.token && row[7] === data.token; });
  if (!client) return refuse('CARD_NOT_FOUND', 'Carte introuvable. Demande à ton coiffeur de la rouvrir.');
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
    if (['staff', 'search', 'client', 'link'].indexOf(data.action) !== -1) return handleStaff(data);
    if (['join', 'reveal', 'stamp', 'gift', 'prize'].indexOf(data.action) === -1) return refuse('INVALID', 'Demande invalide.');
    lock.waitLock(30000);
    if (data.action === 'join') return join(data);
    if (data.action === 'reveal') return revealDraw(data);
    return handleStaff(data);
  } catch (error) {
    console.error(error);
    return refuse('ERROR', 'Enregistrement impossible. Réessaie dans un instant ou signale-le au salon.');
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

function handleStaff(data) {
  const name = staffName(data.staffCode);
  if (!name) return refuse('WRONG_STAFF_CODE', 'Code incorrect. Demande-le au responsable du salon.');
  const clientsSheet = openSheet(CLIENTS_SHEET);
  const visitsSheet = openSheet(VISITS_SHEET);
  const clients = readRows(clientsSheet, CLIENT_HEADERS.length);
  const visits = readRows(visitsSheet, VISIT_HEADERS.length);
  const now = new Date();
  const today = function (row) { return dayKey(new Date(row[0])) === dayKey(now); };

  if (data.action === 'staff') {
    return jsonResult({ ok: true, staff: name, clients: clients.length, cutsToday: visits.filter(function (row) { return row[12] === CUT && today(row); }).length });
  }
  if (data.action === 'search') {
    const text = String(data.query || '').trim().toLowerCase();
    const digits = text.replace(/\D/g, '').replace(/^0(?=\d{9}$)/, '2250');
    const found = text.length < 3 ? [] : clients.filter(function (row) {
      return String(row[1]).toLowerCase().indexOf(text) !== -1 || (digits.length >= 4 && String(row[2]).indexOf(digits) !== -1);
    });
    return jsonResult({ ok: true, results: found.slice(0, 10).map(function (row) { return staffView(row, visits); }) });
  }

  const index = clients.findIndex(function (row) { return data.id && row[10] === data.id; });
  if (index === -1) return refuse('INVALID', 'Cette carte n’est pas une carte du salon.');
  const client = clients[index];
  const mine = visitsOf(client, visits);
  const reply = function (extra) { return jsonResult(Object.assign({ ok: true, client: staffView(client, visits) }, extra || {})); };

  if (data.action === 'client') return reply();
  if (data.action === 'link') return reply({ token: client[7] });
  if (data.action === 'prize') {
    const prize = mine.find(function (row) { return row[9] && row[9] === data.code && row[10]; });
    if (!prize) return refuse('INVALID', 'Lot introuvable.');
    if (prize[11]) return refuse('INVALID', 'Ce lot a déjà été remis.');
    prize[11] = now;
    prize[14] = safeText(name);
    const rowNumber = visits.indexOf(prize) + 2;
    visitsSheet.getRange(rowNumber, 12).setValue(now);
    visitsSheet.getRange(rowNumber, 15).setValue(prize[14]);
    return reply();
  }

  // Coupe ou cadeau : un même appui répété après une coupure réseau ne compte qu’une fois.
  if (!/^[a-f0-9-]{36}$/i.test(String(data.visitId || ''))) return refuse('INVALID', 'Demande invalide.');
  if (visits.some(function (row) { return row[5] === data.visitId; })) return reply();
  const full = Number(client[3]) >= CARD_SIZE;
  let visit;
  if (data.action === 'gift') {
    if (!full) return refuse('INVALID', 'La carte n’est pas encore pleine.');
    visit = [now, client[1], client[2], '', client[4], data.visitId, 'Non', '', FULL_CARD_GIFT, '', '', '', GIFT, safeText(name), ''];
    client[3] = 0;
    client[4] = Number(client[4]) + 1;
  } else {
    if (full) return refuse('CARD_FULL', 'Carte pleine : remets d’abord le cadeau.');
    if (data.confirm !== true && mine.some(function (row) { return row[12] === CUT && today(row); })) {
      return refuse('ALREADY_TODAY', 'Une coupe a déjà été ajoutée aujourd’hui sur cette carte.');
    }
    client[3] = Number(client[3]) + 1;
    client[5] = Number(client[5]) + 1;
    client[6] = now;
    const hasDraw = client[3] > VISITS_BEFORE_DRAW;
    // Le lot est tiré ici, une seule fois : gratter ne fait que le révéler.
    const draw = hasDraw ? Math.random() : 1;
    const prizeId = draw < WIN_RATE ? Math.floor(draw / WIN_RATE * (PRIZES.length - 1)) + 1 : 0;
    visit = [now, client[1], client[2], client[3], client[4], data.visitId, hasDraw ? 'Oui' : 'Non',
      hasDraw ? prizeId : '', hasDraw ? PRIZES[prizeId] : '', prizeId ? newPrizeCode(visits) : '', '', '', CUT, safeText(name), ''];
  }
  visitsSheet.appendRow(visit);
  visits.push(visit);
  clientsSheet.getRange(index + 2, 1, 1, CLIENT_HEADERS.length).setValues([client]);
  return reply({ done: data.action });
}

function findPrize(code) {
  const sheet = openSheet(VISITS_SHEET);
  const rows = readRows(sheet, VISIT_HEADERS.length);
  const index = rows.findIndex(function (row) { return row[9] === code && row[10]; });
  return index === -1 ? null : { sheet: sheet, number: index + 2, values: rows[index] };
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
  const decision = ui.alert('Code valide : ' + match.values[8], 'Client : ' + match.values[1] + '\nWhatsApp : ' + match.values[2] + '\nUtiliser ce code maintenant ?', ui.ButtonSet.YES_NO);
  if (decision === ui.Button.YES) ui.alert(consumePrizeCode(code));
}
