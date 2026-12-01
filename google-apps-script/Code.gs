const RESPONSE_SHEET = 'Reponses Beaufort';
const LEGACY_SHEET = 'sondage';
const CAMPAIGN = 'ouverture-beaufort-v1';
const SOURCES = ['WhatsApp', 'Instagram', 'Un ami / bouche-à-oreille', 'En passant devant le salon', 'Autre'];
const PRIZES = ['Aucun lot', 'Coupe gratuite', '30% de réduction', 'Pigmentation offerte', '20% de réduction', '10% de réduction'];
const HEADERS = ['Date', 'Nom', 'WhatsApp', 'Tranche d’âge', 'Coupe', 'Accueil', 'Attente', 'Source', 'Avis', 'Récompense', 'Code promo', 'Emoji coupe', 'Participation', 'Opération', 'Révélé le', 'Code utilisé le', 'Numéro normalisé', 'Lot ID', 'WhatsApp statut', 'WhatsApp ID message', 'Origine', 'Actualités WhatsApp', 'Accord actualités le'];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Le BeauFORT BarberShop')
    .addItem('Vérifier / utiliser un code', 'redeemPromoCode')
    .addItem('Renvoyer les confirmations en échec', 'retryFailedConfirmations').addToUi();
}

function setupBeaufort() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID', book.getId());
  const sheet = book.getSheetByName(RESPONSE_SHEET) || book.insertSheet(RESPONSE_SHEET);
  sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setBackground('#ffcc00').setFontWeight('bold');
  sheet.setFrozenRows(1);
  sheet.getRange('A:A').setNumberFormat('dd/MM/yyyy HH:mm');
  sheet.getRange('O:P').setNumberFormat('dd/MM/yyyy HH:mm');
  sheet.getRange('W:W').setNumberFormat('dd/MM/yyyy HH:mm');
  sheet.getRange('C:C').setNumberFormat('@');
  sheet.getRange('Q:Q').setNumberFormat('@');
  sheet.autoResizeColumns(1, HEADERS.length);
  const dashboard = book.getSheetByName('Tableau de bord Beaufort') || book.insertSheet('Tableau de bord Beaufort');
  dashboard.getRange('A1:B9').setValues([
    ['Satisfaction Le BeauFORT BarberShop', 'Valeur'], ['Nombre de réponses', ''],
    ['Coupe — moyenne / 5', ''], ['Accueil — moyenne / 5', ''], ['Attente — moyenne / 5', ''],
    ['Clients avec au moins une note ≤ 2', ''], ['Commentaires renseignés', ''],
    ['Lots attribués', ''], ['Source de découverte', 'Nombre'],
  ]);
  dashboard.getRange('B2').setFormula("=COUNTA('Reponses Beaufort'!A2:A)");
  ['E', 'F', 'G'].forEach(function (column, index) {
    dashboard.getRange(index + 3, 2).setFormula("=IFERROR(AVERAGE('Reponses Beaufort'!" + column + '2:' + column + '),0)');
  });
  dashboard.getRange('B6').setFormula("=SUMPRODUCT(('Reponses Beaufort'!A2:A<>\"\")*((('Reponses Beaufort'!E2:E<>\"\")*('Reponses Beaufort'!E2:E<=2)+('Reponses Beaufort'!F2:F<>\"\")*('Reponses Beaufort'!F2:F<=2)+('Reponses Beaufort'!G2:G<>\"\")*('Reponses Beaufort'!G2:G<=2))>0))");
  dashboard.getRange('B7').setFormula("=COUNTIF('Reponses Beaufort'!I2:I,\"?*\")");
  dashboard.getRange('B8').setFormula("=COUNTIF('Reponses Beaufort'!K2:K,\"?*\")");
  SOURCES.forEach(function (source, index) {
    const row = index + 10;
    dashboard.getRange(row, 1).setValue(source);
    dashboard.getRange(row, 2).setFormula("=COUNTIF('Reponses Beaufort'!H2:H,A" + row + ')');
  });
  dashboard.getRange('B3:B5').setNumberFormat('0.00');
  dashboard.getRange('A1:B1').setBackground('#ffcc00').setFontWeight('bold');
  dashboard.getRange('A9:B9').setBackground('#ffcc00').setFontWeight('bold');
  dashboard.getRange('A16:B16').setValues([['Codes utilisés', "=COUNT('Reponses Beaufort'!P2:P)"]]);
  dashboard.setFrozenRows(1);
  dashboard.autoResizeColumns(1, 2);
  // Les anciens enregistrements et leurs cadeaux restent conservés.
  if (sheet.getLastRow() > 1) {
    const oldRows = sheet.getRange(2, 1, sheet.getLastRow() - 1, HEADERS.length).getValues();
    oldRows.forEach(function (row, index) {
      if (row[12]) return;
      const prizeId = PRIZES.indexOf(String(row[9]));
      sheet.getRange(index + 2, 13, 1, 6).setValues([[
        Utilities.getUuid(), CAMPAIGN, row[0] || new Date(), '', normalizePhone(row[2]), Math.max(0, prizeId),
      ]]);
    });
  }
  importLegacyResponses(book, sheet);
  onOpen();
}

function importLegacyResponses(book, destination) {
  const source = book.getSheetByName(LEGACY_SHEET);
  if (!source || source.getLastRow() < 2) return;
  const existing = destination.getLastRow() > 1
    ? destination.getRange(2, 1, destination.getLastRow() - 1, HEADERS.length).getValues() : [];
  const imported = new Set(existing.map(function (row) { return row[20]; }));
  const rows = source.getRange(2, 1, source.getLastRow() - 1, 8).getValues();
  rows.forEach(function (row, index) {
    const origin = LEGACY_SHEET + ':' + source.getSheetId() + ':' + (index + 2);
    if (imported.has(origin) || !row[2]) return;
    const date = row[0] instanceof Date ? row[0] : new Date(row[0]);
    const validDate = isNaN(date.getTime()) ? new Date() : date;
    const prizeId = Math.max(0, PRIZES.indexOf(String(row[6])));
    destination.appendRow([
      validDate, safeText(row[1]), safeText(row[2]), safeText(row[3]), '', '', '', '',
      safeText(row[5]), safeText(row[6]), safeText(row[7]), safeText(row[4]),
      Utilities.getUuid(), CAMPAIGN, validDate, '', normalizePhone(row[2]), prizeId,
      'Historique — aucun nouvel envoi', '', origin,
    ]);
    imported.add(origin);
  });
}

function jsonResult(value) {
  return ContentService.createTextOutput(JSON.stringify(Object.assign({ version: 2 }, value)))
    .setMimeType(ContentService.MimeType.JSON);
}

// Diagnostic public sans lecture de contacts, sans tirage et sans écriture.
function doGet(event) {
  if (!event || !event.parameter || event.parameter.action !== 'health') {
    return jsonResult({ ok: false, code: 'INVALID_ACTION', message: 'Requête invalide.' });
  }
  try {
    getResponseSheet();
    return jsonResult({ ok: true, revision: 'identity-after-result-v6', unlimitedPlays: true, optionalAge: true, automaticWhatsApp: Boolean(twilioConfig()), marketingConsent: true });
  } catch {
    return jsonResult({ ok: false, code: 'SETUP_REQUIRED', message: 'Le service de participation n’est pas encore configuré. Merci de prévenir le salon.' });
  }
}

function getResponseSheet() {
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id) throw new Error('Exécuter setupBeaufort avant le déploiement.');
  const sheet = SpreadsheetApp.openById(id).getSheetByName(RESPONSE_SHEET);
  if (!sheet) throw new Error('Exécuter setupBeaufort pour ajouter les colonnes de consentement.');
  const headers = sheet.getRange(1, 18, 1, 6).getValues()[0];
  if (headers[0] !== 'Lot ID' || headers[3] !== 'Origine' ||
      headers[4] !== 'Actualités WhatsApp' || headers[5] !== 'Accord actualités le') {
    throw new Error('Exécuter setupBeaufort pour ajouter les colonnes de consentement.');
  }
  return sheet;
}

function findParticipation(sheet, participationId) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;
  const match = sheet.getRange(2, 13, lastRow - 1, 1)
    .createTextFinder(participationId)
    .matchEntireCell(true)
    .findNext();
  if (!match) return null;
  const rowNumber = match.getRow();
  const row = sheet.getRange(rowNumber, 1, 1, HEADERS.length).getValues()[0];
  return row[13] === CAMPAIGN ? { rowNumber: rowNumber, row: row } : null;
}

function normalizePhone(value) {
  let digits = String(value || '').replace(/^'/, '').replace(/\D/g, '');
  if (digits.indexOf('00') === 0) digits = digits.slice(2);
  // Le salon utilise les numéros ivoiriens : formats local et +225 identiques.
  if (digits.length === 10) digits = '225' + digits;
  return digits;
}

function participationResult(row) {
  const revealed = Boolean(row[14]);
  const result = { ok: true, saved: true, revealed: revealed };
  if (revealed) {
    result.rewardId = Number(row[17]);
    result.codePromo = String(row[10] || '');
    result.nomPrenom = String(row[1] || '').replace(/^'/, '');
    result.contact = String(row[2] || '').replace(/^'/, '');
    result.marketingConsent = row[21] === 'Oui';
  }
  return result;
}

function doPost(event) {
  const lock = LockService.getScriptLock();
  try {
    const data = JSON.parse(event.postData.contents);
    if (['save', 'status', 'reveal', 'profile'].indexOf(data.action) === -1 ||
        !/^[a-f0-9-]{36}$/i.test(String(data.participationId || ''))) {
      return jsonResult({ ok: false, message: 'Participation invalide.' });
    }
    // Une simple reprise d’état ne modifie rien et ne doit pas attendre le verrou global.
    if (data.action !== 'status') lock.waitLock(30000);
    const sheet = getResponseSheet();
    const match = findParticipation(sheet, data.participationId);
    if (match) {
      const row = match.row;
      const rowNumber = match.rowNumber;
      if (data.action === 'reveal' && !row[14]) {
        row[14] = new Date();
        sheet.getRange(rowNumber, 15).setValue(row[14]);
        sheet.getRange(rowNumber, 19).setValue('Résultat affiché dans l’application');
      }
      let confirmation = null;
      if (data.action === 'profile') {
        if (!row[14]) return jsonResult({ ok: false, message: 'Révèle ton résultat avant d’enregistrer tes coordonnées.' });
        const rawContact = String(data.contact || '').trim();
        const phone = normalizePhone(rawContact);
        const name = String(data.nomPrenom || '').trim();
        if (!/^\+?[0-9\s()\-]+$/.test(rawContact) || !/^\d{8,15}$/.test(phone) || name.split(/\s+/).length < 2 || name.length > 80) {
          return jsonResult({ ok: false, message: 'Saisis ton nom, ton prénom et un numéro WhatsApp valide.' });
        }
        row[1] = safeText(name);
        row[2] = safeText(rawContact);
        row[16] = phone;
        const consent = data.marketingConsent === true;
        const consentDate = consent ? new Date() : '';
        sheet.getRange(rowNumber, 2, 1, 2).setValues([[row[1], row[2]]]);
        sheet.getRange(rowNumber, 17).setValue(phone);
        sheet.getRange(rowNumber, 22, 1, 2).setValues([[consent ? 'Oui' : 'Non', consentDate]]);
        row[21] = consent ? 'Oui' : 'Non';
        row[22] = consentDate;
        confirmation = sendWinConfirmation(sheet, rowNumber, row);
      }
      const outcome = participationResult(row);
      if (confirmation) outcome.confirmation = confirmation;
      return jsonResult(outcome);
    }
    if (data.action === 'status') return jsonResult({ ok: true, saved: false, revealed: false });
    if (data.action === 'reveal') return jsonResult({ ok: false, message: 'Envoie ton avis avant de jouer.' });
    if (data.action === 'profile') return jsonResult({ ok: false, message: 'Participation introuvable.' });
    if (['noteCoupe', 'noteAccueil', 'noteAttente'].some(function (key) {
      return !Number.isInteger(data[key]) || data[key] < 1 || data[key] > 5;
    })) return jsonResult({ ok: false, message: 'Choisis une note pour la coupe, l’accueil et le temps d’attente.' });
    if (SOURCES.indexOf(data.sourceDecouverte) === -1) {
      return jsonResult({ ok: false, message: 'Indique comment tu as connu le salon.' });
    }
    // 4 % par cadeau, 80 % sans lot : le client ne décide ni du lot ni du code.
    const draw = Math.random();
    const prizeId = draw < 0.2 ? Math.floor(draw / 0.04) + 1 : 0;
    let code = '';
    if (prizeId) {
      do {
        code = 'BBF-' + Utilities.getUuid().replace(/-/g, '').slice(0, 10).toUpperCase();
        const lastRow = sheet.getLastRow();
        const duplicate = lastRow > 1 && sheet.getRange(2, 11, lastRow - 1, 1)
          .createTextFinder(code)
          .matchEntireCell(true)
          .findNext();
        if (!duplicate) break;
      } while (true);
    }
    const row = [
      new Date(), '', '', safeText(data.trancheAge),
      data.noteCoupe, data.noteAccueil, data.noteAttente, safeText(data.sourceDecouverte),
      safeText(data.avis), PRIZES[prizeId], code, safeText(data.noteEmoji),
      data.participationId, CAMPAIGN, '', '', '', prizeId, 'En attente du grattage', '', '',
    ];
    sheet.appendRow(row);
    return jsonResult(participationResult(row));
  } catch {
    return jsonResult({ ok: false, message: 'Enregistrement impossible. Réessaie dans un instant ou signale-le au salon.' });
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

function findPromo(sheet, code) {
  if (sheet.getLastRow() < 2) return null;
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, HEADERS.length).getValues();
  const index = rows.findIndex(function (row) { return String(row[10]) === code; });
  return index === -1 ? null : { number: index + 2, values: rows[index] };
}

function consumePromoCode(code) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sheet = getResponseSheet();
    const match = findPromo(sheet, code);
    if (!match || !match.values[14]) return 'Code invalide ou pas encore révélé.';
    if (!match.values[1] || !match.values[2]) return 'Le gagnant doit enregistrer son nom complet et son WhatsApp avant de réclamer ce cadeau.';
    if (match.values[15]) return 'Ce code a déjà été utilisé.';
    sheet.getRange(match.number, 16).setValue(new Date());
    return 'Code utilisé : ' + match.values[9];
  } finally { lock.releaseLock(); }
}

function redeemPromoCode() {
  const ui = SpreadsheetApp.getUi();
  const input = ui.prompt('Code Le BeauFORT BarberShop', 'Saisis le code présenté par le client.', ui.ButtonSet.OK_CANCEL);
  if (input.getSelectedButton() !== ui.Button.OK) return;
  const code = input.getResponseText().trim().toUpperCase();
  if (!/^BBF-[A-Z0-9]{6,10}$/.test(code)) { ui.alert('Code invalide.'); return; }
  const match = findPromo(getResponseSheet(), code);
  if (!match || !match.values[14]) { ui.alert('Code invalide ou pas encore révélé.'); return; }
  if (!match.values[1] || !match.values[2]) { ui.alert('Le gagnant doit enregistrer son nom complet et son WhatsApp avant de réclamer ce cadeau.'); return; }
  if (match.values[15]) { ui.alert('Ce code a déjà été utilisé.'); return; }
  const decision = ui.alert('Code valide : ' + match.values[9], 'Gagnant : ' + match.values[1] + '\nWhatsApp : ' + match.values[2] + '\nUtiliser ce code maintenant ?', ui.ButtonSet.YES_NO);
  if (decision === ui.Button.YES) ui.alert(consumePromoCode(code));
}

function safeText(value) {
  const text = String(value == null ? '' : value).slice(0, 5000);
  return /^[=+\-@\s]/.test(text) ? "'" + text : text;
}

// --- Confirmation de gain par WhatsApp (Twilio) ---------------------------------------------
// Réglages dans Apps Script : Paramètres du projet → Propriétés du script.
//   TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_WHATSAPP_FROM (ex. whatsapp:+14155238886)
//   TWILIO_CONTENT_SID (facultatif) : modèle approuvé, variables {{1}} prénom, {{2}} lot, {{3}} code.
// Sans ces réglages, aucun message n'est envoyé. Jamais de jeton dans le code ni dans la feuille.
function twilioConfig() {
  const properties = PropertiesService.getScriptProperties();
  const sid = properties.getProperty('TWILIO_ACCOUNT_SID');
  const token = properties.getProperty('TWILIO_AUTH_TOKEN');
  const from = properties.getProperty('TWILIO_WHATSAPP_FROM');
  if (!sid || !token || !from) return null;
  return {
    sid: sid, token: token,
    from: from.indexOf('whatsapp:') === 0 ? from : 'whatsapp:' + from,
    contentSid: properties.getProperty('TWILIO_CONTENT_SID') || '',
  };
}

function winMessageParts(row) {
  const name = String(row[1] || '').replace(/^'/, '').trim();
  return {
    firstName: name.split(/\s+/)[0] || 'toi',
    prize: PRIZES[Number(row[17])] || '',
    code: String(row[10] || ''),
  };
}

function winMessageBody(parts) {
  return 'Bonjour ' + parts.firstName + ', félicitations ! Tu as gagné « ' + parts.prize + ' » chez Le BeauFORT BarberShop.\n' +
    'Ton code : ' + parts.code + '\n' +
    'Présente-le au salon lors de ta prochaine visite (utilisable une seule fois). À très vite !';
}

// Envoie une seule fois (colonne « WhatsApp ID message » = preuve d'envoi). Ne fait jamais échouer l'enregistrement.
function sendWinConfirmation(sheet, rowNumber, row) {
  const config = twilioConfig();
  if (!config) return 'disabled';
  if (!Number(row[17]) || !row[10] || !row[16] || !row[1]) return 'skipped';
  if (row[19]) return 'sent';
  const parts = winMessageParts(row);
  const payload = { To: 'whatsapp:+' + row[16], From: config.from };
  if (config.contentSid) {
    payload.ContentSid = config.contentSid;
    payload.ContentVariables = JSON.stringify({ 1: parts.firstName, 2: parts.prize, 3: parts.code });
  } else {
    payload.Body = winMessageBody(parts);
  }
  let status;
  let messageId = '';
  try {
    const response = UrlFetchApp.fetch('https://api.twilio.com/2010-04-01/Accounts/' + config.sid + '/Messages.json', {
      method: 'post',
      payload: payload,
      headers: { Authorization: 'Basic ' + Utilities.base64Encode(config.sid + ':' + config.token) },
      muteHttpExceptions: true,
    });
    const code = response.getResponseCode();
    let body = {};
    try { body = JSON.parse(response.getContentText() || '{}'); } catch { body = {}; }
    if (code >= 200 && code < 300 && body.sid) {
      messageId = String(body.sid);
      status = 'Confirmation envoyée';
    } else {
      status = 'Échec envoi : ' + (body.code || code);
    }
  } catch {
    status = 'Échec envoi : réseau';
  }
  row[18] = status;
  row[19] = messageId;
  sheet.getRange(rowNumber, 19, 1, 2).setValues([[status, messageId]]);
  return messageId ? 'sent' : 'failed';
}

// Menu : renvoie les confirmations restées en échec (numéro corrigé, réseau, compte Twilio).
function retryFailedConfirmations() {
  const ui = SpreadsheetApp.getUi();
  if (!twilioConfig()) { ui.alert('Twilio n’est pas configuré dans les propriétés du script.'); return; }
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  let sent = 0;
  let failed = 0;
  try {
    const sheet = getResponseSheet();
    if (sheet.getLastRow() < 2) { ui.alert('Aucune confirmation à renvoyer.'); return; }
    const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, HEADERS.length).getValues();
    rows.forEach(function (row, index) {
      if (String(row[18]).indexOf('Échec envoi') !== 0) return;
      const result = sendWinConfirmation(sheet, index + 2, row);
      if (result === 'sent') sent++; else if (result === 'failed') failed++;
    });
  } finally { lock.releaseLock(); }
  ui.alert('Confirmations envoyées : ' + sent + '\nEn échec : ' + failed);
}
