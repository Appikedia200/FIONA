import { Router, Request, Response } from 'express';
import prisma from '../../config/database';
import { authMiddleware } from '../../middleware/auth.middleware';
import { requireActiveSubscription } from '../../middleware/subscription.middleware';
import { logger } from '../../utils/logger.util';

const router = Router();
router.use(authMiddleware);
router.use(requireActiveSubscription);

/** GET /api/technician/telegram/bots - Get technician's own bots */
router.get('/bots', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const bots = await prisma.telegramBot.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });
    res.json({
      success: true,
      bots: bots.map((b) => ({
        id: b.id,
        name: b.name,
        chatId: b.chatId,
        active: b.active,
        createdAt: b.createdAt,
        tokenMasked: b.token.slice(0, 8) + '…',
      })),
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/** POST /api/technician/telegram/bots - Add bot (linked to technician) */
router.post('/bots', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const { name, token, chatId } = req.body;
    if (!name || !token || !chatId)
      return res.status(400).json({ success: false, error: 'name, token and chatId are required' });

    // Validate token with Telegram
    const check = await fetch(`https://api.telegram.org/bot${token}/getMe`);
    const checkData = await check.json() as any;
    if (!checkData.ok)
      return res.status(400).json({ success: false, error: `Invalid token: ${checkData.description}` });

    const bot = await prisma.telegramBot.create({
      data: { name, token, chatId, active: true, userId },
    });
    res.json({
      success: true,
      bot: {
        id: bot.id,
        name: bot.name,
        chatId: bot.chatId,
        active: bot.active,
        createdAt: bot.createdAt,
        tokenMasked: bot.token.slice(0, 8) + '…',
      },
    });
  } catch (err: any) {
    logger.error('Create telegram bot error:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

/** PATCH /api/technician/telegram/bots/:id - Update own bot */
router.patch('/bots/:id', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const { name, chatId, active } = req.body;
    const updated = await prisma.telegramBot.update({
      where: { id: req.params.id, userId }, // Ensure bot belongs to user
      data: {
        ...(name !== undefined && { name }),
        ...(chatId !== undefined && { chatId }),
        ...(active !== undefined && { active }),
      },
    });
    res.json({
      success: true,
      bot: {
        id: updated.id,
        name: updated.name,
        chatId: updated.chatId,
        active: updated.active,
        tokenMasked: updated.token.slice(0, 8) + '…',
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/** DELETE /api/technician/telegram/bots/:id - Delete own bot */
router.delete('/bots/:id', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) return res.status(401).json({ success: false, error: 'Unauthorized' });

    await prisma.telegramBot.delete({
      where: { id: req.params.id, userId }, // Ensure bot belongs to user
    });
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/** POST /api/technician/telegram/test - Test own bots */
router.post('/test', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const bots = await prisma.telegramBot.findMany({
      where: { active: true, userId },
    });
    if (!bots.length) return res.json({ success: false, error: 'No active bots configured' });

    const results = await Promise.allSettled(
      bots.map(async (bot) => {
        const r = await fetch(`https://api.telegram.org/bot${bot.token}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: bot.chatId,
            text: '\u2705 FIOONA notification test \u2014 bot is working!',
          }),
        });
        const d = await r.json() as any;
        if (!d.ok) throw new Error(d.description || 'Error');
        return bot.name;
      }),
    );

    res.json({
      success: true,
      passed: results.filter((r) => r.status === 'fulfilled').map((r) => (r as any).value),
      failed: results.filter((r) => r.status === 'rejected').map((r) => (r as any).reason?.message),
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
