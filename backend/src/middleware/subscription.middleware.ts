import { Request, Response, NextFunction } from 'express';
import prisma from '../config/database';
import { logger } from '../utils/logger.util';

export async function requireActiveSubscription(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const user = (req as any).user;
    
    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'Not authenticated',
      });
    }

    // Skip subscription check for non-technicians
    if (user.role !== 'TECHNICIAN') {
      return next();
    }

    // Fetch subscription
    const subscription = await prisma.subscription.findUnique({
      where: { userId: user.userId },
    });

    // No subscription found
    if (!subscription || subscription.status === 'PENDING') {
      return res.status(402).json({
        success: false,
        error: 'No active subscription.',
        code: 'NO_SUBSCRIPTION',
      });
    }

    // Check if subscription expired
    if (!subscription.isLifetime && subscription.expiresAt) {
      const now = new Date();
      if (subscription.expiresAt < now) {
        // Update status to EXPIRED
        await prisma.subscription.update({
          where: { id: subscription.id },
          data: { status: 'EXPIRED' },
        });

        return res.status(402).json({
          success: false,
          error: 'Subscription expired.',
          code: 'SUBSCRIPTION_EXPIRED',
        });
      }
    }

    // Check status
    if (subscription.status === 'EXPIRED') {
      return res.status(402).json({
        success: false,
        error: 'Subscription expired.',
        code: 'SUBSCRIPTION_EXPIRED',
      });
    }

    // Subscription is active, proceed
    next();
  } catch (error: any) {
    logger.error('Subscription middleware error:', error.message);
    return res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
}
