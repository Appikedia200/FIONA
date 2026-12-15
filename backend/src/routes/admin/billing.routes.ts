import { Router, Request, Response } from 'express';
import prisma from '../../config/database';
import { requireAdmin } from '../../middleware/rbac.middleware';
import { authMiddleware } from '../../middleware/auth.middleware';
import { logger } from '../../utils/logger.util';
import bcrypt from 'bcryptjs';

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

    if (!payment.userId) {
      return res.status(400).json({ success: false, error: 'Payment has no linked user. Email must be collected first.' });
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

    // Send Telegram notification to user
    const user = payment.user;
    if (user && user.telegramChatId) {
      try {
        // Check if user needs password generation
        if (!user.password || user.status === 'PENDING') {
          // Generate random password
          const generatePassword = (): string => {
            const chars = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
            let password = '';
            for (let i = 0; i < 12; i++) {
              password += chars.charAt(Math.floor(Math.random() * chars.length));
            }
            return password;
          };

          const generatedPassword = generatePassword();
          const hashedPassword = await bcrypt.hash(generatedPassword, 10);

          // Update user
          await prisma.user.update({
            where: { id: user.id },
            data: {
              password: hashedPassword,
              status: 'ACTIVE',
              approvedAt: new Date(),
              approvedBy: adminUserId,
            },
          });

          // Create download token
          const downloadToken = await prisma.downloadToken.create({
            data: {
              userId: user.id,
              expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
            },
          });

          const downloadUrl = `${process.env.APP_DOWNLOAD_URL || 'https://panel.fioona.org'}/download/${downloadToken.token}`;

          // Send credentials via Telegram (using raw bot API)
          const botToken = process.env.FIOONA_BOT_TOKEN;
          if (botToken) {
            const telegramMessage = `✅ Payment Confirmed by Admin!\n\n` +
              `Your FIONA account is ready:\n` +
              `📧 Email: ${user.email}\n` +
              `🔑 Password: \`${generatedPassword}\`\n\n` +
              `Download the desktop app:\n${downloadUrl}\n\n` +
              `🔒 This download link expires in 24 hours.`;

            await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                chat_id: user.telegramChatId,
                text: telegramMessage,
                parse_mode: 'Markdown',
              }),
            });

            logger.success(`Sent credentials to ${user.email} via Telegram`);
          }
        } else {
          // Existing user - just notify subscription renewed
          const botToken = process.env.FIOONA_BOT_TOKEN;
          if (botToken) {
            const telegramMessage = `✅ Payment Confirmed by Admin!\n\n` +
              `Your subscription has been activated.\n` +
              `✨ Active until: ${newExpiresAt.toLocaleDateString()}`;

            await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                chat_id: user.telegramChatId,
                text: telegramMessage,
              }),
            });

            logger.success(`Sent renewal notification to ${user.email} via Telegram`);
          }
        }
      } catch (notifyError: any) {
        logger.error('Telegram notification error:', notifyError.message);
        // Don't fail the request if notification fails
      }
    }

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
    const { btcWallet, usdtWallet, priceUsdt, priceBtc, adminNotificationChatId } = req.body;

    const settings = await prisma.adminSettings.upsert({
      where: { id: 'singleton' },
      create: {
        id: 'singleton',
        btcWallet,
        usdtWallet,
        priceUsdt: parseFloat(priceUsdt) || 50,
        priceBtc: parseFloat(priceBtc) || 0.0005,
        adminNotificationChatId: adminNotificationChatId || null,
      },
      update: {
        btcWallet,
        usdtWallet,
        priceUsdt: parseFloat(priceUsdt) || 50,
        priceBtc: parseFloat(priceBtc) || 0.0005,
        adminNotificationChatId: adminNotificationChatId || null,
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

/**
 * GET /api/admin/billing/btc-rate
 * Fetch live BTC/USD rate from CoinGecko (proxied server-side)
 */
router.get('/btc-rate', async (req: Request, res: Response) => {
  try {
    const response = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd');
    const data = await response.json() as { bitcoin: { usd: number } };
    return res.json({ success: true, rate: data.bitcoin.usd });
  } catch (error: any) {
    logger.error('Fetch BTC rate error:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to fetch BTC rate' });
  }
});

export default router;
