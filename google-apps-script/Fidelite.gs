// Carte de fidélité et tombola. À installer dans un Google Sheets distinct de celui du jeu (voir INSTALLATION-FIDELITE.md).
const CLIENTS_SHEET = 'Clients fidélité';
const VISITS_SHEET = 'Visites';
const SETTINGS_SHEET = 'Réglages';
const TIMEZONE = 'Africa/Abidjan';

// Règles faciles à changer.
const CARD_SIZE = 10; // cases sur une carte
const VISITS_BEFORE_DRAW = 4; // coupes à valider avant la tombola : elle s’ouvre à la suivante
const WIN_RATE = 0.2; // une chance sur cinq, comme le jeu
const MIN_STAFF_CODE = 8; // caractères : un code plus court est ignoré

const PRIZES = ['Aucun lot', 'Coupe gratuite', '30% de réduction', 'Pigmentation offerte', '20% de réduction', '10% de réduction'];
const CLIENT_HEADERS = ['Inscrit le', 'Nom', 'WhatsApp', 'Tampons', 'Carte n°', 'Coupes au total', 'Dernière coupe', 'Jeton', 'Offres WhatsApp', 'Accord offres le'];
const VISIT_HEADERS = ['Date', 'Nom', 'WhatsApp', 'Tampon', 'Carte n°', 'Visite', 'Tombola', 'Lot ID', 'Lot', 'Code', 'Gratté le', 'Code utilisé le', 'Statut', 'Coiffeur', 'Lot remis par'];
const WAITING = 'En attente';
const VALIDATED = 'Validée';
const REFUSED = 'Refusée';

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

function isToday(row) {
  return dayKey(new Date(row[0])) === dayKey(new Date());
}

function visitsOf(client, visits) {
  return visits.filter(function (row) { return String(row[2]) === String(client[2]); });
}

function cardResult(client, visits, extra) {
  const mine = visitsOf(client, visits);
  const today = mine.filter(isToday).pop();
  return jsonResult(Object.assign({
    ok: true,
    token: client[7],
    firstName: String(client[1]).replace(/^'/, '').split(/\s+/)[0],
    stamps: Number(client[3]),
    cardNumber: Number(client[4]),
    cardSize: CARD_SIZE,
    visitsBeforeDraw: VISITS_BEFORE_DRAW,
    // Coupe du jour : waiting, validated, refused ou null.
    today: today ? { [WAITING]: 'waiting', [VALIDATED]: 'validated', [REFUSED]: 'refused' }[today[12]] : null,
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

// Le client a scanné : la coupe attend la validation du coiffeur, sans tampon ni tombola.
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
  if (repeated && index !== -1 && String(repeated[2]) === phone) return cardResult(clients[index], visits);
  if (repeated) return refuse('INVALID', 'Demande invalide.');
  const expected = printCode();
  if (!expected || data.code !== expected) return refuse('WRONG_QR', 'Ce QR code n’est plus valable. Scanne celui affiché au salon.');

  if (index === -1) {
    const name = String(data.nomPrenom || '').trim().replace(/\s+/g, ' ');
    if (name.length < 2 || name.length > 80) return refuse('INVALID', 'Saisis ton nom.');
    const consent = data.marketingConsent === true;
    const client = [now, safeText(name), phone, 0, 1, 0, '', Utilities.getUuid(), consent ? 'Oui' : 'Non', consent ? now : ''];
    clientsSheet.appendRow(client);
    clients.push(client);
    index = clients.length - 1;
  }

  const client = clients[index];
  // Une seule coupe par jour, sauf si la demande précédente a été refusée.
  if (visitsOf(client, visits).some(function (row) { return isToday(row) && row[12] !== REFUSED; })) return cardResult(client, visits);
  const visit = [now, client[1], phone, '', '', data.visitId, '', '', '', '', '', '', WAITING, '', ''];
  visitsSheet.appendRow(visit);
  visits.push(visit);
  return cardResult(client, visits);
}

function staffResult(name, clients, visits) {
  return jsonResult({
    ok: true,
    staff: name,
    waiting: visits.filter(function (row) { return row[12] === WAITING && isToday(row); }).map(function (row) {
      const client = clients.find(function (item) { return String(item[2]) === String(row[2]); });
      const stamps = client ? Number(client[3]) : 0;
      return {
        visitId: row[5],
        name: String(row[1]).replace(/^'/, ''),
        phoneEnd: String(row[2]).slice(-4),
        time: Utilities.formatDate(new Date(row[0]), TIMEZONE, 'HH:mm'),
        nextStamp: stamps >= CARD_SIZE ? 1 : stamps + 1,
        cardSize: CARD_SIZE,
      };
    }),
  });
}

// Le coiffeur valide ou refuse. Le tampon et le tirage n’existent qu’à partir d’ici.
function decideVisit(data, name) {
  const clientsSheet = openSheet(CLIENTS_SHEET);
  const visitsSheet = openSheet(VISITS_SHEET);
  const clients = readRows(clientsSheet, CLIENT_HEADERS.length);
  const visits = readRows(visitsSheet, VISIT_HEADERS.length);
  const index = visits.findIndex(function (row) { return row[5] === data.visitId; });
  // Déjà traitée, par un collègue ou un double appui : on renvoie seulement la liste à jour.
  if (index === -1 || visits[index][12] !== WAITING || !isToday(visits[index])) return staffResult(name, clients, visits);

  const visit = visits[index];
  if (data.approve === true) {
    const clientIndex = clients.findIndex(function (row) { return String(row[2]) === String(visit[2]); });
    if (clientIndex === -1) return refuse('INVALID', 'Client introuvable.');
    const client = clients[clientIndex];
    // Une carte pleine laisse place à une nouvelle à la coupe suivante.
    if (Number(client[3]) >= CARD_SIZE) {
      client[3] = 0;
      client[4] = Number(client[4]) + 1;
    }
    client[3] = Number(client[3]) + 1;
    client[5] = Number(client[5]) + 1;
    client[6] = new Date();
    const hasDraw = client[3] > VISITS_BEFORE_DRAW;
    // Le lot est tiré ici, une seule fois : gratter ne fait que le révéler.
    const draw = hasDraw ? Math.random() : 1;
    const prizeId = draw < WIN_RATE ? Math.floor(draw / WIN_RATE * (PRIZES.length - 1)) + 1 : 0;
    visit[3] = client[3];
    visit[4] = client[4];
    visit[6] = hasDraw ? 'Oui' : 'Non';
    visit[7] = hasDraw ? prizeId : '';
    visit[8] = hasDraw ? PRIZES[prizeId] : '';
    visit[9] = prizeId ? newPrizeCode(visits) : '';
    visit[12] = VALIDATED;
    clientsSheet.getRange(clientIndex + 2, 1, 1, CLIENT_HEADERS.length).setValues([client]);
  } else {
    visit[12] = REFUSED;
  }
  visit[13] = safeText(name);
  visitsSheet.getRange(index + 2, 1, 1, VISIT_HEADERS.length).setValues([visit]);
  return staffResult(name, clients, visits);
}

function handleStaff(data) {
  const name = staffName(data.staffCode);
  if (!name) return refuse('WRONG_STAFF_CODE', 'Code incorrect. Demande-le au responsable du salon.');
  if (data.action === 'decide') return decideVisit(data, name);
  if (data.action === 'prize') {
    const match = findPrize(String(data.code || '').trim().toUpperCase());
    if (!match) return refuse('INVALID', 'Code invalide ou carte pas encore grattée.');
    if (match.values[11]) return refuse('INVALID', 'Ce code a déjà été utilisé.');
    if (data.confirm === true) {
      match.sheet.getRange(match.number, 12).setValue(new Date());
      match.sheet.getRange(match.number, 15).setValue(safeText(name));
    }
    return jsonResult({ ok: true, prize: match.values[8], name: String(match.values[1]).replace(/^'/, ''), phoneEnd: String(match.values[2]).slice(-4), used: data.confirm === true });
  }
  return staffResult(name, readRows(openSheet(CLIENTS_SHEET), CLIENT_HEADERS.length), readRows(openSheet(VISITS_SHEET), VISIT_HEADERS.length));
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
    if (data.action === 'staff') return handleStaff(data);
    if (['visit', 'reveal', 'decide', 'prize'].indexOf(data.action) === -1) return refuse('INVALID', 'Demande invalide.');
    lock.waitLock(30000);
    if (data.action === 'visit') return addVisit(data);
    if (data.action === 'reveal') return revealDraw(data);
    return handleStaff(data);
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
