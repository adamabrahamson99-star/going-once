import type { PrismaClient } from './generated/prisma/client.ts';

// Providers return a current store-verified record bound to the guest. No client-supplied grant flags.
export type VerifiedPurchase = { sessionId: string; productId: string; transaction: string; active: boolean };
export interface PurchaseVerifier {
  platform: 'apple' | 'google' | 'sandbox';
  verify(receipt: string): Promise<VerifiedPurchase | null>;
}
export async function restorePurchase(
  db: PrismaClient,
  sessionId: string,
  receipt: string,
  provider: PurchaseVerifier,
) {
  if (provider.platform === 'sandbox' && process.env.NODE_ENV !== 'test') throw Error('Sandbox unavailable');
  const purchase = await provider.verify(receipt);
  if (!purchase || purchase.sessionId !== sessionId) throw Error('Invalid purchase');
  const ref = provider.platform + ':' + purchase.transaction;
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "GuestSession" WHERE id=${sessionId}::uuid FOR UPDATE`;
    const existing = await tx.entitlement.findUnique({ where: { storeTransactionRef: ref } });
    if (existing && (existing.sessionId !== sessionId || existing.productId !== purchase.productId))
      throw Error('Purchase conflict');
    const status = purchase.active ? 'ACTIVE' : 'REVOKED';
    return tx.entitlement.upsert({
      where: { storeTransactionRef: ref },
      create: {
        sessionId,
        platform: provider.platform,
        productId: purchase.productId,
        storeTransactionRef: ref,
        status,
        verifiedAt: new Date(),
      },
      update: { status, verifiedAt: new Date() },
    });
  });
}
