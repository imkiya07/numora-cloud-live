import { Injectable } from '@nestjs/common';
import { ProviderKind } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TelecomProvider } from './telecom.types';
import { TelnyxProvider } from './telnyx.provider';
import { TwilioProvider } from './twilio.provider';

export interface ProviderStatus {
  provider: ProviderKind;
  displayName: string;
  configured: boolean;
  isDefault: boolean;
  enabled: boolean;
}

/**
 * Registry + resolver for telecom providers.
 *
 * Two implementations exist (Telnyx primary, Twilio). The provider used for
 * NEW number searches/orders is the one marked isDefault on its
 * ProviderAccount row — selectable in Admin → Providers. Numbers already
 * purchased stay bound to their own provider: sends and releases for a
 * CustomerNumber always route to CustomerNumber.provider, never to the
 * current default.
 */
@Injectable()
export class TelecomService {
  private impls: Record<ProviderKind, TelecomProvider>;

  constructor(
    private prisma: PrismaService,
    telnyx: TelnyxProvider,
    twilio: TwilioProvider,
  ) {
    this.impls = { TELNYX: telnyx, TWILIO: twilio };
  }

  forKind(kind: ProviderKind): TelecomProvider { return this.impls[kind]; }

  async defaultKind(): Promise<ProviderKind> {
    const row = await this.prisma.providerAccount.findFirst({ where: { isDefault: true, enabled: true } });
    return row?.provider ?? ProviderKind.TELNYX;
  }

  async active(): Promise<TelecomProvider> {
    return this.forKind(await this.defaultKind());
  }

  async statuses(): Promise<ProviderStatus[]> {
    const rows = await this.prisma.providerAccount.findMany({ orderBy: { provider: 'asc' } });
    return rows.map((r) => ({
      provider: r.provider,
      displayName: r.displayName,
      configured: this.impls[r.provider].configured,
      isDefault: r.isDefault,
      enabled: r.enabled,
    }));
  }
}
