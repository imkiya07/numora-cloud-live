import { Injectable } from '@nestjs/common';
import Stripe from 'stripe';

/**
 * Thin Stripe wrapper. When STRIPE_SECRET_KEY is unset, `configured` is
 * false and every caller must surface the honest 503 PAYMENTS_NOT_CONFIGURED
 * state — no fake checkout URLs or fake success anywhere.
 */
@Injectable()
export class StripeService {
  get configured() { return !!process.env.STRIPE_SECRET_KEY; }
  get webhookConfigured() { return !!(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET); }

  client(): Stripe {
    return new Stripe(process.env.STRIPE_SECRET_KEY || '', { apiVersion: '2024-12-18.acacia' as any });
  }

  async createCheckoutSession(params: {
    amountCents: number;
    currency?: string;
    productName: string;
    successUrl: string;
    cancelUrl: string;
    customerEmail?: string;
    metadata: Record<string, string>;
  }): Promise<{ id: string; url: string }> {
    const stripe = this.client();
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      line_items: [{
        price_data: {
          currency: params.currency || 'usd',
          product_data: { name: params.productName },
          unit_amount: params.amountCents,
        },
        quantity: 1,
      }],
      success_url: params.successUrl,
      cancel_url: params.cancelUrl,
      customer_email: params.customerEmail,
      metadata: params.metadata,
    });
    return { id: session.id, url: session.url || '' };
  }

  constructEvent(rawBody: Buffer, signature: string): Stripe.Event {
    return this.client().webhooks.constructEvent(rawBody, signature, process.env.STRIPE_WEBHOOK_SECRET || '');
  }

  async refund(paymentIntentId: string, amountCents: number): Promise<string> {
    const r = await this.client().refunds.create({ payment_intent: paymentIntentId, amount: amountCents });
    return r.id;
  }
}
