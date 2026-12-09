import { Router, Request, Response } from 'express';
import prisma from '../../config/database';
import { authMiddleware } from '../../middleware/auth.middleware';
import { logger } from '../../utils/logger.util';

const router = Router();

// Apply auth middleware to all routes
router.use(authMiddleware);

/**
 * GET /api/technician/billing/status
 * Get subscription status and payment history
 */
router.get('/status', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;

    if (!userId) {
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }

    // Fetch subscription
    const subscription = await prisma.subscription.findUnique({
      where: { userId },
    });

    // Fetch last 20 payments
    const payments = await prisma.payment.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    // Fetch admin settings for wallets and prices
    const adminSettings = await prisma.adminSettings.findUnique({
      where: { id: 'singleton' },
    });

    // Calculate days left
    let daysLeft: number | null = null;
    if (subscription && !subscription.isLifetime && subscription.expiresAt) {
      const now = new Date();
      const diff = subscription.expiresAt.getTime() - now.getTime();
      daysLeft = Math.max(0, Math.ceil(diff / 86400000));
    }

    return res.json({
      success: true,
      subscription: subscription
        ? {
            status: subscription.status,
            isLifetime: subscription.isLifetime,
            expiresAt: subscription.expiresAt,
            daysLeft,
          }
        : null,
      payments,
      wallets: {
        btc: adminSettings?.btcWallet || null,
        usdt: adminSettings?.usdtWallet || null,
        priceUsdt: adminSettings?.priceUsdt || 50,
        priceBtc: adminSettings?.priceBtc || 0.0005,
      },
    });
  } catch (error: any) {
    logger.error('Get billing status error:', error.message);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/technician/billing/payment
 * Submit payment proof
 */
router.post('/payment', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;

    if (!userId) {
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }

    const { amount, currency, txHash, subscriptionMonths = 1 } = req.body;

    // Validate currency
    if (currency !== 'BTC' && currency !== 'USDT') {
      return res.status(400).json({ success: false, error: 'Invalid currency' });
    }

    if (!amount || !txHash) {
      return res.status(400).json({ success: false, error: 'Amount and txHash are required' });
    }

    // Create payment
    const payment = await prisma.payment.create({
      data: {
        userId,
        amount: parseFloat(amount),
        currency,
        txHash,
        subscriptionMonths: parseInt(subscriptionMonths, 10) || 1,
        status: 'PENDING',
      },
    });

    logger.info(`Payment submitted by user ${userId}: ${payment.id}`);

    return res.json({
      success: true,
      payment,
    });
  } catch (error: any) {
    logger.error('Submit payment error:', error.message);
    return res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
