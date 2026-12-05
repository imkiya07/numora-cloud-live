import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { PrismaService } from './prisma/prisma.service';
import { MailerService } from './mailer/mailer.service';
import { AuthService } from './auth/auth.service';
import { AuthController } from './auth/auth.controller';
import { TelnyxProvider } from './providers/telnyx.provider';
import { TwilioProvider } from './providers/twilio.provider';
import { TelecomService } from './providers/telecom.service';
import { StripeService } from './stripe-svc/stripe.service';
import { WalletService } from './wallet/wallet.service';
import { NumbersService } from './numbers/numbers.service';
import { NumbersController } from './numbers/numbers.controller';
import { MessagingController } from './messaging/messaging.controller';
import { BillingController } from './billing/billing.controller';
import { PortalController } from './portal/portal.controller';
import { PublicController } from './public/public.controller';
import { WebhooksController } from './webhooks/webhooks.controller';
import { AdminAuthController, AdminController } from './admin/admin.controller';
import { RolesGuard } from './common/guards';

@Module({
  imports: [PrismaModule],
  controllers: [
    AuthController, PublicController, NumbersController, MessagingController,
    BillingController, PortalController, WebhooksController,
    AdminAuthController, AdminController,
  ],
  providers: [
    MailerService, AuthService, TelnyxProvider, TwilioProvider, TelecomService,
    StripeService, WalletService, NumbersService, RolesGuard,
  ],
  exports: [NumbersService, WalletService, TelecomService],
})
export class AppModule {}
