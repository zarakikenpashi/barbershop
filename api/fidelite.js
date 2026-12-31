import process from 'node:process';
import { ParticipationServiceError, participationFailure, readScriptResponse } from './participation.js';

export async function forwardLoyalty(data, webhookUrl, request = fetch) {
  if (!webhookUrl || !/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/.test(webhookUrl)) {
    throw new ParticipationServiceError('WEBHOOK_MISSING', 'La carte de fidélité n’est pas encore configurée. Merci de prévenir le salon.');
  }
  if (!data || !['join', 'card', 'reveal', 'staff', 'search', 'client', 'link', 'stamp', 'gift', 'prize'].includes(data.action)) throw new Error('Requête invalide.');
  return readScriptResponse(await request(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(55000),
  }));
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, message: 'Méthode non autorisée.' });
  }
  try {
    const data = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    return res.status(200).json(await forwardLoyalty(data, process.env.LOYALTY_WEBHOOK_URL));
  } catch (error) {
    const failure = participationFailure(error);
    console.error('[fidelite]', failure.code, error.name, error.cause?.code || '');
    return res.status(503).json(failure);
  }
}
