import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import { ProviderKind } from '@prisma/client';
import { providerNotConfigured } from '../common/errors';
import { NumberCandidate, NumberSearchParams, ProviderOrderResult, ProviderSmsResult, TelecomProvider } from './telecom.types';

/**
 * Twilio provider (second implementation behind the same abstraction).
 * Real Twilio REST API client (account SID + auth token, HTTP Basic auth):
 *  - number search:  GET  /2010-04-01/Accounts/{SID}/AvailablePhoneNumbers/{CC}/{Type}.json
 *  - number order:   POST /2010-04-01/Accounts/{SID}/IncomingPhoneNumbers.json
 *  - release:        DELETE /2010-04-01/Accounts/{SID}/IncomingPhoneNumbers/{PN SID}.json
 *  - messaging:      POST /2010-04-01/Accounts/{SID}/Messages.json
 *  - webhooks:       form-encoded POSTs signed with X-Twilio-Signature
 *                    (HMAC-SHA1 over URL + sorted params), verified in the
 *                    webhooks module with validateTwilioSignature().
 * When TWILIO_ACCOUNT_SID or TWILIO_AUTH_TOKEN is unset every operation
 * throws PROVIDER_NOT_CONFIGURED.
 */
@Injectable()
export class TwilioProvider implements TelecomProvider {
  readonly kind = ProviderKind.TWILIO;
  readonly displayName = 'Twilio';
  private log = new Logger('TwilioProvider');
  private base = 'https://api.twilio.com/2010-04-01';

  get configured() { return !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN); }
  private requireConfigured() { if (!this.configured) throw providerNotConfigured('Twilio'); }
  private get sid() { return process.env.TWILIO_ACCOUNT_SID || ''; }

  private async call(path: string, init: RequestInit = {}): Promise<any> {
    const auth = Buffer.from(`${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64');
    const res = await fetch(`${this.base}${path}`, { ...init, headers: { Authorization: `Basic ${auth}`, ...(init.headers || {}) } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = (data as any)?.message || `Twilio API error (${res.status})`;
      throw new Error(msg);
    }
    return data;
  }

  private form(fields: Record<string, string>): URLSearchParams {
    const body = new URLSearchParams();
    for (const [k, v] of Object.entries(fields)) if (v !== undefined && v !== '') body.set(k, v);
    return body;
  }

  async searchNumbers(params: NumberSearchParams): Promise<NumberCandidate[]> {
    this.requireConfigured();
    const typePath = params.type === 'mobile' ? 'Mobile' : params.type === 'tollfree' ? 'TollFree' : 'Local';
    const q = new URLSearchParams();
    if (params.sms !== undefined) q.set('SmsEnabled', String(params.sms));
    if (params.voice !== undefined) q.set('VoiceEnabled', String(params.voice));
    if (params.areaCode) q.set('AreaCode', params.areaCode);
    q.set('PageSize', String(params.limit ?? 20));
    const data = await this.call(`/Accounts/${this.sid}/AvailablePhoneNumbers/${params.countryCode.toUpperCase()}/${typePath}.json?${q.toString()}`);
    const rows: any[] = (data as any)?.available_phone_numbers || [];
    return rows.map((r) => ({
      phoneNumber: r.phone_number,
      countryCode: params.countryCode.toUpperCase(),
      type: params.type || 'local',
      smsEnabled: !!(r.capabilities?.SMS ?? r.capabilities?.sms),
      voiceEnabled: !!(r.capabilities?.voice),
      providerRef: r.phone_number,
    } as NumberCandidate));
  }

  async orderNumber(phoneNumber: string): Promise<ProviderOrderResult> {
    this.requireConfigured();
    const pub = (process.env.PUBLIC_API_URL || '').replace(/\/$/, '');
    const fields: Record<string, string> = { PhoneNumber: phoneNumber };
    if (pub) {
      fields.SmsUrl = `${pub}/api/webhooks/twilio`;
      fields.SmsMethod = 'POST';
      fields.VoiceUrl = `${pub}/api/webhooks/twilio/voice`;
      fields.VoiceMethod = 'POST';
    }
    const data = await this.call(`/Accounts/${this.sid}/IncomingPhoneNumbers.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: this.form(fields),
    });
    const sid = (data as any)?.sid || '';
    return { providerOrderId: sid, providerNumberId: sid };
  }

  async releaseNumber(providerNumberId: string): Promise<void> {
    this.requireConfigured();
    await this.call(`/Accounts/${this.sid}/IncomingPhoneNumbers/${encodeURIComponent(providerNumberId)}.json`, { method: 'DELETE' });
  }

  async sendSms(from: string, to: string, body: string): Promise<ProviderSmsResult> {
    this.requireConfigured();
    const pub = (process.env.PUBLIC_API_URL || '').replace(/\/$/, '');
    const fields: Record<string, string> = { From: from, To: to, Body: body };
    if (pub) fields.StatusCallback = `${pub}/api/webhooks/twilio/status`;
    const data = await this.call(`/Accounts/${this.sid}/Messages.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: this.form(fields),
    });
    const d = data as any;
    return { providerMessageId: d?.sid || '', status: d?.status || 'queued' };
  }
}

/**
 * Validates an X-Twilio-Signature header. Twilio signs the exact public URL
 * plus every POST parameter sorted by name, concatenated as key+value, with
 * HMAC-SHA1 keyed by the account auth token, base64-encoded.
 */
export function validateTwilioSignature(authToken: string, signature: string, url: string, params: Record<string, string>): boolean {
  try {
    if (!authToken || !signature || !url) return false;
    let data = url;
    for (const key of Object.keys(params).sort()) data += key + params[key];
    const expected = crypto.createHmac('sha1', authToken).update(Buffer.from(data, 'utf-8')).digest('base64');
    const a = Buffer.from(expected);
    const b = Buffer.from(signature);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
