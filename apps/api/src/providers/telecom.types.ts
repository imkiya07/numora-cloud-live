import { ProviderKind } from '@prisma/client';

export interface NumberSearchParams {
  countryCode: string;
  type?: string; // local | mobile | tollfree
  areaCode?: string;
  sms?: boolean;
  voice?: boolean;
  limit?: number;
}

export interface NumberCandidate {
  phoneNumber: string;
  countryCode: string;
  type: string;
  smsEnabled: boolean;
  voiceEnabled: boolean;
  providerRef?: string;
}

export interface ProviderOrderResult {
  providerOrderId: string;
  providerNumberId: string;
}

export interface ProviderSmsResult {
  providerMessageId: string;
  status: string; // provider-reported status, stored verbatim-ish (mapped by caller)
}

/**
 * One telecom provider implementation. Every implementation MUST throw the
 * shared PROVIDER_NOT_CONFIGURED ApiError from any operation when its
 * credentials are unset — implementations never invent numbers, prices or
 * availability.
 */
export interface TelecomProvider {
  readonly kind: ProviderKind;
  readonly displayName: string;
  readonly configured: boolean;
  searchNumbers(params: NumberSearchParams): Promise<NumberCandidate[]>;
  orderNumber(phoneNumber: string): Promise<ProviderOrderResult>;
  releaseNumber(providerNumberId: string): Promise<void>;
  sendSms(from: string, to: string, body: string): Promise<ProviderSmsResult>;
}
