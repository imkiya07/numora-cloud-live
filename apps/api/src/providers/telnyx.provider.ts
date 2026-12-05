import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import { ProviderKind } from '@prisma/client';
import { providerNotConfigured } from '../common/errors';
import { NumberCandidate, NumberSearchParams, ProviderOrderResult, ProviderSmsResult, TelecomProvider } from './telecom.types';

/**
 * Telnyx provider (primary). Real Telnyx API v2 client:
 *  - number search:  GET  /v2/available_phone_numbers
 *  - number order:   POST /v2/number_orders, then resolve the phone number id
 *  - release:        DELETE /v2/phone_numbers/:id
 *  - messaging:      POST /v2/messages
 *  - webhooks:       Ed25519 signatures (telnyx-signature-ed25519 +
 *                    telnyx-timestamp headers), verified in webhooks module.
 * When TELNYX_API_KEY is unset every operation throws PROVIDER_NOT_CONFIGURED.
 */
@Injectable()
export class TelnyxProvider implements TelecomProvider {
  readonly kind = ProviderKind.TELNYX;
  readonly displayName = 'Telnyx';
  private log = new Logger('TelnyxProvider');
  private base = 'https://api.telnyx.com/v2';

  get configured() { return !!process.env.TELNYX_API_KEY; }
  private requireConfigured() { if (!this.configured) throw providerNotConfigured('Telnyx'); }

  private async call(path: string, init: RequestInit = {}): Promise<any> {
    const res = await fetch(`${this.base}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${process.env.TELNYX_API_KEY}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = (data as any)?.errors?.[0]?.detail || `Telnyx API error (${res.status})`;
      throw new Error(msg);
    }
    return data;
  }

  async searchNumbers(params: NumberSearchParams): Promise<NumberCandidate[]> {
    this.requireConfigured();
    const q = new URLSearchParams();
    q.set('filter[country_code]', params.countryCode.toUpperCase());
    if (params.type) q.set('filter[phone_number_type]', params.type === 'tollfree' ? 'toll_free' : params.type);
    if (params.areaCode) q.set('filter[national_destination_code]', params.areaCode);
    if (params.sms) q.append('filter[features][]', 'sms');
    if (params.voice) q.append('filter[features][]', 'voice');
    q.set('page[size]', String(params.limit ?? 20));
    const data = await this.call(`/available_phone_numbers?${q.toString()}`);
    const rows: any[] = (data as any)?.data || [];
    return rows.map((r) => {
      const features: string[] = (r.features || []).map((f: any) => (typeof f === 'string' ? f : f?.name)).filter(Boolean);
      return {
        phoneNumber: r.phone_number,
        countryCode: params.countryCode.toUpperCase(),
        type: params.type || 'local',
        smsEnabled: features.includes('sms'),
        voiceEnabled: features.includes('voice'),
        providerRef: r.phone_number,
      } as NumberCandidate;
    });
  }

  async orderNumber(phoneNumber: string): Promise<ProviderOrderResult> {
    this.requireConfigured();
    const body: any = { phone_numbers: [{ phone_number: phoneNumber }] };
    if (process.env.TELNYX_MESSAGING_PROFILE_ID) body.phone_numbers[0].messaging_profile_id = process.env.TELNYX_MESSAGING_PROFILE_ID;
    if (process.env.TELNYX_CONNECTION_ID) body.phone_numbers[0].connection_id = process.env.TELNYX_CONNECTION_ID;
    const order = await this.call('/number_orders', { method: 'POST', body: JSON.stringify(body) });
    const orderId = (order as any)?.data?.id || '';
    // Resolve the purchased phone number's own id for later release/config.
    let numberId = orderId;
    try {
      const found = await this.call(`/phone_numbers?filter[phone_number]=${encodeURIComponent(phoneNumber)}`);
      const row = (found as any)?.data?.[0];
      if (row?.id) numberId = row.id;
    } catch (e) { this.log.warn(`could not resolve Telnyx phone number id for ${phoneNumber}: ${(e as Error).message}`); }
    return { providerOrderId: orderId, providerNumberId: numberId };
  }

  async releaseNumber(providerNumberId: string): Promise<void> {
    this.requireConfigured();
    await this.call(`/phone_numbers/${encodeURIComponent(providerNumberId)}`, { method: 'DELETE' });
  }

  async sendSms(from: string, to: string, body: string): Promise<ProviderSmsResult> {
    this.requireConfigured();
    const payload: any = { from, to, text: body };
    if (process.env.TELNYX_MESSAGING_PROFILE_ID) payload.messaging_profile_id = process.env.TELNYX_MESSAGING_PROFILE_ID;
    const data = await this.call('/messages', { method: 'POST', body: JSON.stringify(payload) });
    const d = (data as any)?.data || {};
    return { providerMessageId: d.id || '', status: d.to?.[0]?.status || 'queued' };
  }
}

/**
 * Verifies a Telnyx webhook Ed25519 signature.
 * Signed content is `${timestamp}|${rawBody}`; the public key is the base64
 * 32-byte Ed25519 key from the Telnyx portal (TELNYX_PUBLIC_KEY).
 */
export function verifyTelnyxSignature(publicKeyB64: string, signatureB64: string, timestamp: string, rawBody: Buffer | string): boolean {
  try {
    if (!publicKeyB64 || !signatureB64 || !timestamp) return false;
    // Reject stale timestamps (5-minute tolerance, per Telnyx guidance).
    const ts = Number(timestamp);
    if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > 300) return false;
    const rawKey = Buffer.from(publicKeyB64, 'base64');
    if (rawKey.length !== 32) return false;
    const der = Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), rawKey]);
    const key = crypto.createPublicKey({ key: der, format: 'der', type: 'spki' });
    const body = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : rawBody;
    return crypto.verify(null, Buffer.from(`${timestamp}|${body}`), key, Buffer.from(signatureB64, 'base64'));
  } catch {
    return false;
  }
}
