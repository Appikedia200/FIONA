import { Router, Request, Response } from 'express';
import prisma from '../../config/database';
import { requireAdmin } from '../../middleware/rbac.middleware';
import { authMiddleware } from '../../middleware/auth.middleware';
import { logger } from '../../utils/logger.util';
import botService from '../../services/fioona-bot.service';

const router = Router();

// Apply auth then admin check to all routes
router.use(authMiddleware);
router.use(requireAdmin);

/**
 * GET /api/admin/billing/overview
 * Get overview of all technicians with subscriptions
 */
router.get('/overview', async (req: Request, res: Response) => {
  try {
    const technicians = await prisma.user.findMany({
      where: { role: 'TECHNICIAN' },
      include: {
        subscription: true,
        payments: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
        loginSessions: {
          where: { isActive: true },
          orderBy: { loggedInAt: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return res.json({
      success: true,
      technicians,
    });
  } catch (error: any) {
    logger.error('Get billing overview error:', error.message);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/admin/billing/payments/pending
 * Get all pending payments
 */
router.get('/payments/pending', async (req: Request, res: Response) => {
  try {
    const payments = await prisma.payment.findMany({
      where: { status: 'PENDING' },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return res.json({
      success: true,
      payments,
    });
  } catch (error: any) {
    logger.error('Get pending payments error:', error.message);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/admin/billing/payments/:paymentId/confirm
 * Confirm payment and activate/extend subscription
 */
router.post('/payments/:paymentId/confirm', async (req: Request, res: Response) => {
  try {
    const { paymentId } = req.params;
    const adminUserId = (req as any).user?.id;

    // Find payment
    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
      include: { user: true },
    });

    if (!payment) {
      return res.status(404).json({ success: false, error: 'Payment not found' });
    }

    if (payment.status !== 'PENDING') {
      return res.status(400).json({ success: false, error: 'Payment already processed' });
    }

    // Calculate new expiresAt
    const subscription = await prisma.subscription.findUnique({
      where: { userId: payment.userId },
    });

    const now = new Date();
    let newExpiresAt: Date;

    if (subscription && subscription.expiresAt && subscription.expiresAt > now) {
      // Extend from current expiry
      newExpiresAt = new Date(subscription.expiresAt.getTime() + payment.subscriptionMonths * 30 * 24 * 60 * 60 * 1000);
    } else {
      // Start from today
      newExpiresAt = new Date(now.getTime() + payment.subscriptionMonths * 30 * 24 * 60 * 60 * 1000);
    }

    // Transaction: update payment and upsert subscription
    await prisma.$transaction([
      prisma.payment.update({
        where: { id: paymentId },
        data: {
          status: 'CONFIRMED',
          confirmedAt: new Date(),
          confirmedBy: adminUserId,
        },
      }),
      prisma.subscription.upsert({
        where: { userId: payment.userId },
        create: {
          userId: payment.userId,
          status: 'ACTIVE',
          isLifetime: false,
          expiresAt: newExpiresAt,
        },
        update: {
          status: 'ACTIVE',
          expiresAt: newExpiresAt,
        },
      }),
    ]);

    logger.success(`Payment ${paymentId} confirmed by admin ${adminUserId}`);
    botService.notifyConfirmedPayment(paymentId).catch((e: any) => logger.error('Bot notify confirm error:', e.message));

    return res.json({
      success: true,
      message: 'Payment confirmed and subscription activated',
    });
  } catch (error: any) {
    logger.error('Confirm payment error:', error.message);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/admin/billing/payments/:paymentId/reject
 * Reject payment
 */
router.post('/payments/:paymentId/reject', async (req: Request, res: Response) => {
  try {
    const { paymentId } = req.params;

    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
    });

    if (!payment) {
      return res.status(404).json({ success: false, error: 'Payment not found' });
    }

    await prisma.payment.update({
      where: { id: paymentId },
      data: { status: 'REJECTED' },
    });

    logger.info(`Payment ${paymentId} rejected`);
    botService.notifyRejectedPayment(paymentId).catch((e: any) => logger.error('Bot notify reject error:', e.message));

    return res.json({
      success: true,
      message: 'Payment rejected',
    });
  } catch (error: any) {
    logger.error('Reject payment error:', error.message);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/admin/billing/users/:userId/lifetime
 * Grant lifetime subscription
 */
router.post('/users/:userId/lifetime', async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;

    // Upsert subscription
    await prisma.subscription.upsert({
      where: { userId },
      create: {
        userId,
        status: 'ACTIVE',
        isLifetime: true,
        expiresAt: null,
      },
      update: {
        status: 'ACTIVE',
        isLifetime: true,
        expiresAt: null,
      },
    });

    logger.success(`Lifetime subscription granted to user ${userId}`);

    return res.json({
      success: true,
      message: 'Lifetime subscription granted',
    });
  } catch (error: any) {
    logger.error('Grant lifetime error:', error.message);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/admin/billing/users/:userId/subscription
 * Manually grant a N-month subscription to a user
 */
router.post('/users/:userId/subscription', async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const { months = 1 } = req.body;

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + months * 30);

    await prisma.subscription.upsert({
      where: { userId },
      create: {
        userId,
        status: 'ACTIVE',
        isLifetime: false,
        expiresAt,
      },
      update: {
        status: 'ACTIVE',
        isLifetime: false,
        expiresAt,
      },
    });

    // Also make sure user is ACTIVE
    await prisma.user.update({
      where: { id: userId },
      data: { status: 'ACTIVE' },
    });

    logger.success(`${months}-month subscription granted to user ${userId}`);

    return res.json({ success: true, message: `${months}-month subscription granted.` });
  } catch (error: any) {
    logger.error('Grant subscription error:', error.message);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/admin/billing/settings
 * Get admin billing settings
 */
router.get('/settings', async (req: Request, res: Response) => {
  try {
    const settings = await prisma.adminSettings.findUnique({
      where: { id: 'singleton' },
    });

    return res.json({
      success: true,
      settings: settings || {
        btcWallet: null,
        usdtWallet: null,
        priceUsdt: 50,
        priceBtc: 0.0005,
      },
    });
  } catch (error: any) {
    logger.error('Get settings error:', error.message);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/admin/billing/settings
 * Update billing settings
 */
router.post('/settings', async (req: Request, res: Response) => {
  try {
    const { btcWallet, usdtWallet, priceUsdt, priceBtc } = req.body;

    const settings = await prisma.adminSettings.upsert({
      where: { id: 'singleton' },
      create: {
        id: 'singleton',
        btcWallet,
        usdtWallet,
        priceUsdt: parseFloat(priceUsdt) || 50,
        priceBtc: parseFloat(priceBtc) || 0.0005,
      },
      update: {
        btcWallet,
        usdtWallet,
        priceUsdt: parseFloat(priceUsdt) || 50,
        priceBtc: parseFloat(priceBtc) || 0.0005,
      },
    });

    logger.success('Billing settings updated');

    return res.json({
      success: true,
      settings,
    });
  } catch (error: any) {
    logger.error('Update settings error:', error.message);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/admin/billing/logins
 * Get all login sessions
 */
router.get('/logins', async (req: Request, res: Response) => {
  try {
    const sessions = await prisma.loginSession.findMany({
      include: {
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            role: true,
          },
        },
      },
      orderBy: { loggedInAt: 'desc' },
      take: 200,
    });

    return res.json({
      success: true,
      sessions,
    });
  } catch (error: any) {
    logger.error('Get logins error:', error.message);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * DELETE /api/admin/billing/users/:userId/device
 * Clear device lock (machineId and pcName)
 */
router.delete('/users/:userId/device', async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;

    await prisma.user.update({
      where: { id: userId },
      data: {
        machineId: null,
        pcName: null,
      },
    });

    logger.success(`Device lock cleared for user ${userId}`);

    return res.json({
      success: true,
      message: 'Device lock cleared',
    });
  } catch (error: any) {
    logger.error('Clear device error:', error.message);
    return res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
