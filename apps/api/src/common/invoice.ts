import { PrismaService } from '../prisma/prisma.service';

/** Sequential, human-readable invoice numbers (INV-000001). Insert-only rows. */
export async function nextInvoiceNumber(prisma: PrismaService): Promise<string> {
  const count = await prisma.invoice.count();
  return `INV-${String(count + 1).padStart(6, '0')}`;
}

export async function createInvoice(
  prisma: PrismaService,
  data: { userId: string; amountCents: number; description: string; paymentId?: string; orderId?: string; currency?: string },
) {
  return prisma.invoice.create({
    data: {
      number: await nextInvoiceNumber(prisma),
      userId: data.userId,
      amountCents: data.amountCents,
      currency: data.currency || 'usd',
      status: 'paid',
      description: data.description,
      paymentId: data.paymentId,
      orderId: data.orderId,
    },
  });
}
