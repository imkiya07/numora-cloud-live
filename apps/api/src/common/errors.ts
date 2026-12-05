import { HttpException, HttpStatus } from '@nestjs/common';
// Error responses carry a stable machine-readable `code` alongside the message.
export class ApiError extends HttpException {
  constructor(status: HttpStatus, code: string, message: string) {
    super({ code, message }, status);
  }
}
export const paymentsNotConfigured = () =>
  new ApiError(HttpStatus.SERVICE_UNAVAILABLE, 'PAYMENTS_NOT_CONFIGURED', 'Payments are not configured on this server.');
export const providerNotConfigured = (provider: string) =>
  new ApiError(HttpStatus.SERVICE_UNAVAILABLE, 'PROVIDER_NOT_CONFIGURED', `The ${provider} telecom provider is not configured on this server.`);
