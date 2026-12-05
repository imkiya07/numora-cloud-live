import { IsBoolean, IsEmail, IsIn, IsInt, IsOptional, IsString, Min, MinLength } from 'class-validator';

export class RegisterDto { @IsString() @MinLength(1) name: string; @IsEmail() email: string; @IsString() @MinLength(8) password: string; }
export class LoginDto { @IsEmail() email: string; @IsString() password: string; }
export class RefreshDto { @IsString() refreshToken: string; }
export class TokenDto { @IsString() token: string; }
export class ResetPasswordDto { @IsString() token: string; @IsString() @MinLength(8) password: string; }
export class ForgotDto { @IsEmail() email: string; }
export class UpdateProfileDto { @IsOptional() @IsString() @MinLength(1) name?: string; }
export class ChangePasswordDto { @IsString() currentPassword: string; @IsString() @MinLength(8) newPassword: string; }

export class SearchNumbersDto {
  @IsString() countryCode: string;
  @IsOptional() @IsIn(['local', 'mobile', 'tollfree']) type?: string;
  @IsOptional() @IsString() areaCode?: string;
  @IsOptional() @IsBoolean() sms?: boolean;
  @IsOptional() @IsBoolean() voice?: boolean;
}

export class CreateOrderDto {
  @IsString() countryCode: string;
  @IsOptional() @IsString() phoneNumber?: string;
  @IsOptional() @IsString() inventoryId?: string;
  @IsOptional() @IsIn(['local', 'mobile', 'tollfree']) numberType?: string;
  @IsOptional() @IsBoolean() smsRequired?: boolean;
  @IsOptional() @IsBoolean() voiceRequired?: boolean;
  @IsIn(['wallet', 'card']) paymentMethod: string;
  @IsOptional() @IsString() idempotencyKey?: string;
}

export class SendMessageDto {
  @IsString() customerNumberId: string;
  @IsString() to: string;
  @IsString() @MinLength(1) body: string;
}

export class TopupDto { @IsInt() @Min(100) amountCents: number; }

export class ApiKeyDto { @IsString() @MinLength(1) label: string; }
export class WebhookEndpointDto { @IsString() url: string; @IsOptional() events?: string[]; }

export class TicketDto { @IsString() @MinLength(1) subject: string; @IsString() @MinLength(1) body: string; @IsOptional() @IsIn(['low', 'normal', 'high']) priority?: string; }
export class TicketReplyDto { @IsString() @MinLength(1) body: string; }

export class WalletAdjustDto { @IsInt() amountCents: number; @IsString() @MinLength(3) reason: string; }
export class RefundDto {
  @IsOptional() @IsString() paymentId?: string;
  @IsOptional() @IsString() invoiceId?: string;
  @IsInt() @Min(1) amountCents: number;
  @IsString() @MinLength(3) reason: string;
}
export class AdminUserStatusDto { @IsIn(['ACTIVE', 'SUSPENDED']) status: string; }
export class AdminRoleDto { @IsIn(['CUSTOMER', 'SUPPORT', 'FINANCE', 'SUPER_ADMIN']) role: string; }

export class CountryPriceDto {
  @IsOptional() monthlyPriceCents?: number | null;
  @IsOptional() setupFeeCents?: number | null;
  @IsOptional() smsOutboundCents?: number | null;
  @IsOptional() smsInboundCents?: number | null;
  @IsOptional() voicePerMinuteCents?: number | null;
  @IsOptional() @IsBoolean() active?: boolean;
}
export class UsageRateDto { @IsOptional() unitPriceCents?: number | null; }
export class PricingPlanDto {
  @IsString() @MinLength(1) name: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsInt() @Min(0) monthlyFeeCents?: number;
  @IsOptional() @IsInt() @Min(0) includedSms?: number;
  @IsOptional() @IsInt() @Min(0) includedVoiceMinutes?: number;
  @IsOptional() @IsBoolean() active?: boolean;
}
export class InventoryDto {
  @IsIn(['TELNYX', 'TWILIO']) provider: string;
  @IsString() phoneNumber: string;
  @IsString() countryCode: string;
  @IsOptional() @IsString() countryName?: string;
  @IsOptional() @IsIn(['local', 'mobile', 'tollfree']) type?: string;
  @IsOptional() @IsBoolean() smsEnabled?: boolean;
  @IsOptional() @IsBoolean() voiceEnabled?: boolean;
  @IsOptional() @IsInt() monthlyCostCents?: number;
  @IsOptional() @IsString() providerRef?: string;
}

export class VerificationSubmitDto {
  @IsString() @MinLength(1) fullName: string;
  @IsString() @MinLength(1) documentType: string;
  @IsString() @MinLength(1) documentRef: string;
  @IsOptional() @IsString() country?: string;
}

export class InventoryUpdateDto {
  @IsOptional() @IsIn(['AVAILABLE', 'RESERVED', 'SOLD', 'UNAVAILABLE']) status?: string;
  @IsOptional() @IsBoolean() smsEnabled?: boolean;
  @IsOptional() @IsBoolean() voiceEnabled?: boolean;
}
