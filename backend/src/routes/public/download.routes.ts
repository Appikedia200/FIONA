import { Router, Request, Response } from 'express';
import prisma from '../../config/database';
import { logger } from '../../utils/logger.util';
import fs from 'fs';
import path from 'path';

const router = Router();

/**
 * GET /download/:token
 * Download FIONA installer with one-time token
 * Auto-downloads the .exe file directly
 */
router.get('/:token', async (req: Request, res: Response) => {
  try {
    const { token } = req.params;

    // Find download token
    const downloadToken = await prisma.downloadToken.findUnique({
      where: { token },
      include: { user: true },
    });

    // Check if token is valid
    if (!downloadToken) {
      logger.warn(`Download attempt with invalid token: ${token}`);
      return res.status(404).send('Download link not found.');
    }

    if (downloadToken.used) {
      logger.warn(`Download attempt with used token: ${token}`);
      return res.status(410).send('This download link has already been used.');
    }

    if (downloadToken.expiresAt < new Date()) {
      logger.warn(`Download attempt with expired token: ${token}`);
      return res.status(410).send('This download link has expired.');
    }

    // Mark token as used
    await prisma.downloadToken.update({
      where: { id: downloadToken.id },
      data: { used: true },
    });

    // Get installer path from env
    const installerPath = process.env.INSTALLER_PATH || path.join(__dirname, '../../../downloads/FIONA-Agent-Setup.exe');

    // Check if file exists
    if (!fs.existsSync(installerPath)) {
      logger.error(`Installer file not found at: ${installerPath}`);
      return res.status(500).send('Installer file not available. Contact support.');
    }

    // Get file stats
    const stat = fs.statSync(installerPath);

    // Set headers for auto-download
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', 'attachment; filename="FIONA-Agent-Setup.exe"');
    res.setHeader('Content-Length', stat.size);

    // Stream file - this triggers automatic download
    const fileStream = fs.createReadStream(installerPath);
    fileStream.pipe(res);

    logger.success(`Download started for user: ${downloadToken.user.email}`);

  } catch (error: any) {
    logger.error('Download error:', error.message);
    return res.status(500).send('An error occurred. Contact support.');
  }
});

export default router;
