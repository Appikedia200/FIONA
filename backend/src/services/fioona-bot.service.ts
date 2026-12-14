import prisma from '../config/database';
import { logger } from '../utils/logger.util';
import axios from 'axios';
import bcrypt from 'bcryptjs';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const TelegramBotModule = require('node-telegram-bot-api');
const TelegramBot = TelegramBotModule.default ?? TelegramBotModule;

class FionaBotService {
  // CHANGE 1: Updated class properties
  private bot: any = null;
  private userCurrency: Map<string, string> = new Map();
  private orderTimeouts: Map<string, NodeJS.Timeout> = new Map();
  private addressWatchers: Map<string, NodeJS.Timeout> = new Map();
  private wrongAmountNotified = new Set<string>();
  private verificationInterval: NodeJS.Timeout | null = null;

  initialize() {
    const token = process.env.FIOONA_BOT_TOKEN;

    if (!token) {
      logger.warn('FIOONA_BOT_TOKEN not set. Telegram bot disabled.');
      return;
    }

    this.bot = new TelegramBot(token, { polling: true });
    logger.success('Fioona Bot initialized');

    this.setupHandlers();
    this.startVerificationJob();
  }

  private setupHandlers() {
    if (!this.bot) return;

    // CHANGE 2: Replaced /start handler
    this.bot.onText(/\/start/, async (msg: any) => {
      const chatId = msg.chat.id;
      await this.showMainMenu(chatId);
    });

    // CHANGE 3: Replaced callback_query handler
    this.bot.on('callback_query', async (query: any) => {
      if (!query.data || !query.message) return;
      const chatId = query.message.chat.id;
      const data = query.data;
      await this.bot!.answerCallbackQuery(query.id);

      if (data === 'buy_access') {
        await this.bot!.sendMessage(chatId, 'Select your payment method:', {
          reply_markup: {
            inline_keyboard: [
              [{ text: '\uD83D\uDCB5 USDT (TRC20)', callback_data: 'pay_usdt' }],
              [{ text: '\uD83D\uDFE0 BTC', callback_data: 'pay_btc' }],
              [{ text: '\u25C0\uFE0F Back', callback_data: 'back_main' }],
            ],
          },
        });
      } else if (data === 'pay_usdt') {
        this.userCurrency.set(chatId.toString(), 'USDT');
        await this.createInvoice(chatId, 'USDT');
      } else if (data === 'pay_btc') {
        this.userCurrency.set(chatId.toString(), 'BTC');
        await this.createInvoice(chatId, 'BTC');
      } else if (data === 'my_logins') {
        await this.showMyLogins(chatId);
      } else if (data === 'contact_support') {
        await this.bot!.sendMessage(chatId,
          '\uD83D\uDCDE Contact Support\n\nReach out to our team:\n@Robothck27',
          { reply_markup: { inline_keyboard: [[{ text: '\u25C0\uFE0F Back', callback_data: 'back_main' }]] } }
        );
      } else if (data === 'back_main') {
        await this.showMainMenu(chatId);
      } else if (data === 'refresh_logins') {
        await this.showMyLogins(chatId);
      }
    });

    // CHANGE 4: Replaced message handler
    this.bot.on('message', async (msg: any) => {
      if (!msg.text || msg.text.startsWith('/')) return;
      const chatId = msg.chat.id;
      const text = msg.text.trim();

      // Check if it looks like a transaction hash
      const isTxHash = /^[a-fA-F0-9]{32,64}$/.test(text);

      if (isTxHash) {
        await this.handleTxIdSubmission(chatId, text, msg.from?.username);
      } else if (text.includes('@') && text.includes('.')) {
        // Could be email - handle in context of pending email requests
        // No-op here; email is handled inside createInvoice flow
      } else {
        await this.bot!.sendMessage(chatId,
          '\u274C Command not recognized.\n\nUse /start to see your options or tap the button below.',
          { reply_markup: { inline_keyboard: [[{ text: '\uD83C\uDFE0 Main Menu', callback_data: 'back_main' }]] } }
        );
      }
    });
  }

  // CHANGE 5: New private methods

  private async showMainMenu(chatId: number) {
    await this.bot!.sendMessage(chatId,
      '\uD83D\uDC4B Welcome to Fioona Bot\nYour gateway to the FIONA platform.\n\nWhat would you like to do?',
      {
        reply_markup: {
          inline_keyboard: [
            [{ text: '\uD83D\uDED2 Buy Access', callback_data: 'buy_access' }],
            [{ text: '\uD83D\uDD11 My Logins', callback_data: 'my_logins' }],
            [{ text: '\uD83D\uDCDE Contact Support', callback_data: 'contact_support' }],
          ],
        },
      }
    );
  }

  private async showMyLogins(chatId: number) {
    try {
      const chatIdStr = chatId.toString();
      const users = await prisma.user.findMany({
        where: { telegramChatId: chatIdStr },
        include: { subscription: true },
      });

      if (!users || users.length === 0) {
        await this.bot!.sendMessage(chatId,
          '\u274C No accounts found linked to this Telegram.\n\nUse /start and click Buy Access to get started.',
          { reply_markup: { inline_keyboard: [[{ text: '\uD83D\uDED2 Buy Access', callback_data: 'buy_access' }]] } }
        );
        return;
      }

      let message = '\uD83D\uDD10 Your FIONA Accounts\n\n';
      for (const user of users) {
        const sub = user.subscription;
        const isActive = sub?.status === 'ACTIVE';
        const expiryText = sub?.isLifetime ? 'Lifetime \u2665\uFE0F' :
          sub?.expiresAt ? sub.expiresAt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'No subscription';
        const statusIcon = isActive ? '\u2705' : '\u274C';

        message += `${statusIcon} ${user.email}\n`;
        message += `   Status: ${isActive ? 'Active' : 'Inactive'}\n`;
        message += `   Expires: ${expiryText}\n\n`;
      }

      // Find first active user for download link
      const activeUser = users.find(u => u.subscription?.status === 'ACTIVE');
      if (activeUser) {
        const downloadToken = await prisma.downloadToken.create({
          data: { userId: activeUser.id, expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) },
        });
        const downloadUrl = `${process.env.APP_DOWNLOAD_URL || 'https://panel.fioona.org'}/download/${downloadToken.token}`;
        message += `\uD83D\uDCE5 Download FIONA Agent:\n${downloadUrl}\n\uD83D\uDD12 Link expires in 24 hours.`;
      }

      await this.bot!.sendMessage(chatId, message, {
        reply_markup: {
          inline_keyboard: [
            [{ text: '\uD83D\uDD04 Refresh', callback_data: 'refresh_logins' }],
            [{ text: '\u25C0\uFE0F Back', callback_data: 'back_main' }],
          ],
        },
      });
    } catch (error: any) {
      logger.error('Show my logins error:', error.message);
      await this.bot!.sendMessage(chatId, '\u274C Error loading accounts. Please try again.');
    }
  }

  private async createInvoice(chatId: number, currency: string) {
    try {
      const chatIdStr = chatId.toString();
      const settings = await prisma.adminSettings.findUnique({ where: { id: 'singleton' } });
      if (!settings) {
        await this.bot!.sendMessage(chatId, '\u274C Payment system not configured. Contact support.');
        return;
      }
      const address = currency === 'USDT' ? (settings.usdtWallet || '') : (settings.btcWallet || '');
      const amount = currency === 'USDT' ? settings.priceUsdt : settings.priceBtc;
      const network = currency === 'USDT' ? 'USDT TRON (TRC20)' : 'BTC';
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

      await this.bot!.sendMessage(chatId, '\uD83D\uDCE7 Please enter the email address for this purchase:');

      const emailHandler = async (msg: any) => {
        if (msg.chat.id !== chatId || !msg.text || msg.text.startsWith('/')) return;
        const email = msg.text.trim();
        if (!email.includes('@') || !email.includes('.')) {
          await this.bot!.sendMessage(chatId, '\u274C Invalid email format. Please try again:');
          return;
        }
        this.bot!.removeListener('message', emailHandler);

        let user = await prisma.user.findUnique({ where: { email } });
        if (user) {
          await prisma.user.update({ where: { id: user.id }, data: { telegramChatId: chatIdStr, telegramUsername: msg.from?.username } });
        } else {
          user = await prisma.user.create({
            data: { email, password: '', role: 'TECHNICIAN', status: 'PENDING', telegramChatId: chatIdStr, telegramUsername: msg.from?.username },
          });
          await prisma.subscription.create({ data: { userId: user.id, status: 'PENDING', isLifetime: false } });
        }
        await this.sendInvoice(chatId, chatIdStr, user.id, email, currency, address, amount, network, expiresAt, settings);
      };
      this.bot!.on('message', emailHandler);
    } catch (error: any) {
      logger.error('Create invoice error:', error.message);
      await this.bot!.sendMessage(chatId, '\u274C Error creating invoice. Please try again.');
    }
  }

  private async sendInvoice(chatId: number, chatIdStr: string, userId: string, email: string, currency: string, address: string, amount: number, network: string, expiresAt: Date, settings: any) {
    try {
      // Cancel existing pending orders for this user
      await prisma.payment.updateMany({
        where: { userId, status: 'AWAITING_PAYMENT' },
        data: { status: 'EXPIRED' },
      });

      const invoiceText =
        '\u2705 Invoice Created\n\n' +
        `\uD83D\uDCE6 Product: FIONA Agent Access\n` +
        `\uD83D\uDCC5 Plan: 1 Month\n` +
        `\uD83D\uDCB3 Pay with: ${network}\n` +
        `\uD83D\uDCCD Address: \`${address}\`\n` +
        `\uD83D\uDCB5 Amount: ${amount} ${currency}\n` +
        `\u23F3 Expires in: 60 Minutes\n\n` +
        `\u23F3 Status: Awaiting Payment...\n\n` +
        `\uD83D\uDCE6 Product will be delivered automatically after payment is detected.`;

      const sent = await this.bot!.sendMessage(chatId, invoiceText, { parse_mode: 'Markdown' });

      // Create Payment record with new AWAITING_PAYMENT status
      const payment = await prisma.payment.create({
        data: {
          userId,
          amount,
          currency,
          status: 'AWAITING_PAYMENT',
          subscriptionMonths: 1,
          expiresAt,
          telegramMessageId: sent.message_id,
        },
      });

      logger.success(`Invoice created for ${email}: ${payment.id} (${currency})`);

      // Cancel any existing timer for this user
      const prev = this.orderTimeouts.get(chatIdStr);
      if (prev) clearTimeout(prev);

      // 60-min expiry timer
      const timer = setTimeout(async () => {
        this.orderTimeouts.delete(chatIdStr);
        const existing = this.addressWatchers.get(chatIdStr);
        if (existing) { clearInterval(existing); this.addressWatchers.delete(chatIdStr); }

        const p = await prisma.payment.findFirst({ where: { id: payment.id, status: 'AWAITING_PAYMENT' } });
        if (!p) return;
        await prisma.payment.update({ where: { id: payment.id }, data: { status: 'EXPIRED' } });

        // Edit invoice message to expired
        try {
          await this.bot!.editMessageText(
            '\u274C Invoice Expired\n\nNo payment was received within 60 minutes.\n\nSend /start to place a new order.',
            { chat_id: chatId, message_id: sent.message_id }
          );
        } catch (e: any) {}
      }, 60 * 60 * 1000);
      this.orderTimeouts.set(chatIdStr, timer);

      // Start address watcher (polls blockchain every 30s)
      await this.startAddressWatcher(chatId, address, currency, amount, payment.id, sent.message_id, userId);

    } catch (error: any) {
      logger.error('Send invoice error:', error.message);
    }
  }

  // CHANGE 6: Address watcher + payment detected handler
  private async startAddressWatcher(chatId: number, address: string, currency: string, expectedAmount: number, paymentId: string, messageId: number, userId: string) {
    const seenTxIds = new Set<string>();
    try {
      if (currency === 'USDT') {
        const r = await axios.get(`https://api.trongrid.io/v1/accounts/${address}/transactions/trc20?limit=20`);
        if (r.data?.data) r.data.data.forEach((tx: any) => seenTxIds.add(tx.transaction_id));
      } else {
        const r = await axios.get(`https://blockstream.info/api/address/${address}/txs`);
        if (Array.isArray(r.data)) r.data.forEach((tx: any) => seenTxIds.add(tx.txid));
      }
    } catch (e: any) {}

    const chatKey = chatId.toString();
    const prev = this.addressWatchers.get(chatKey);
    if (prev) clearInterval(prev);

    let consecutiveErrors = 0;
    const watcher = setInterval(async () => {
      try {
        if (currency === 'USDT') {
          const r = await axios.get(`https://api.trongrid.io/v1/accounts/${address}/transactions/trc20?limit=20`, {
            timeout: 10000,
          });
          consecutiveErrors = 0;
          if (!r.data?.data) return;
          for (const tx of r.data.data) {
            if (seenTxIds.has(tx.transaction_id)) continue;
            seenTxIds.add(tx.transaction_id);
            if (tx.to !== address) continue;
            const amt = parseInt(tx.value || '0') / 1000000;
            if (amt >= expectedAmount * 0.99) {
              clearInterval(watcher);
              this.addressWatchers.delete(chatKey);
              await this.onPaymentDetected(chatId, messageId, paymentId, tx.transaction_id, amt, currency, userId);
              return;
            }
          }
        } else {
          const r = await axios.get(`https://blockstream.info/api/address/${address}/txs`, {
            timeout: 10000,
          });
          consecutiveErrors = 0;
          if (!Array.isArray(r.data)) return;
          for (const tx of r.data) {
            if (seenTxIds.has(tx.txid)) continue;
            seenTxIds.add(tx.txid);
            const output = tx.vout?.find((o: any) => o.scriptpubkey_address === address);
            if (!output) continue;
            const amt = output.value / 100000000;
            if (amt >= expectedAmount * 0.99) {
              clearInterval(watcher);
              this.addressWatchers.delete(chatKey);
              await this.onPaymentDetected(chatId, messageId, paymentId, tx.txid, amt, currency, userId);
              return;
            }
          }
        }
      } catch (e: any) {
        consecutiveErrors++;
        const status = e.response?.status;
        if (status === 429) {
          // Rate limited — skip this poll cycle silently, back off after 3 in a row
          if (consecutiveErrors >= 3) {
            logger.warn(`Watcher: rate-limited 3x for ${address} — pausing 2 minutes`);
            clearInterval(watcher);
            this.addressWatchers.delete(chatKey);
            // Re-start watcher after 2 minute cooldown
            setTimeout(() => {
              this.startAddressWatcher(chatId, address, currency, expectedAmount, paymentId, messageId, userId);
            }, 2 * 60 * 1000);
          }
        } else {
          logger.error('Watcher poll error:', e.message);
        }
      }
    }, 60 * 1000); // poll every 60 seconds (was 30s — reduces TronGrid rate-limit hits)

    this.addressWatchers.set(chatKey, watcher);
  }

  private async onPaymentDetected(chatId: number, messageId: number, paymentId: string, txHash: string, amount: number, currency: string, userId: string) {
    try {
      // Cancel expiry timer
      const timer = this.orderTimeouts.get(chatId.toString());
      if (timer) { clearTimeout(timer); this.orderTimeouts.delete(chatId.toString()); }

      // Update payment record
      await prisma.payment.update({
        where: { id: paymentId },
        data: { status: 'DETECTED', txHash },
      });

      // Edit invoice message to show detected
      try {
        await this.bot!.editMessageText(
          '\u2705 Invoice\n\n' +
          `\uD83D\uDCE6 Product: FIONA Agent Access\n` +
          `\uD83D\uDCC5 Plan: 1 Month\n` +
          `\uD83D\uDCB3 Currency: ${currency}\n` +
          `\uD83D\uDCB5 Amount: ${amount} ${currency}\n` +
          `\uD83D\uDD11 TxID: \`${txHash.substring(0, 20)}...\`\n\n` +
          `\uD83D\uDCB3 Status: Paid \u2013 Verifying...\n\n` +
          `\uD83D\uDCE6 Activating your account...`,
          { chat_id: chatId, message_id: messageId, parse_mode: 'Markdown' }
        );
      } catch (e: any) {}

      logger.success(`Payment detected: ${txHash} for payment ${paymentId}`);
    } catch (error: any) {
      logger.error('On payment detected error:', error.message);
    }
  }

  // CHANGE 7: Replaced handleTxIdSubmission — matches TxID to open order
  private async handleTxIdSubmission(chatId: number, txHash: string, username?: string) {
    try {
      const chatIdStr = chatId.toString();
      const user = await prisma.user.findUnique({ where: { telegramChatId: chatIdStr } });

      if (!user) {
        await this.bot!.sendMessage(chatId,
          '\u274C No active order found.\n\nPlease use /start and click Buy Access to create an order first.'
        );
        return;
      }

      // Find their open order
      const openOrder = await prisma.payment.findFirst({
        where: { userId: user.id, status: { in: ['AWAITING_PAYMENT', 'DETECTED'] } },
        orderBy: { createdAt: 'desc' },
      });

      if (!openOrder) {
        await this.bot!.sendMessage(chatId,
          '\u274C No active order found.\n\nYour previous order may have expired. Use /start to create a new order.',
          { reply_markup: { inline_keyboard: [[{ text: '\uD83D\uDED2 Buy Access', callback_data: 'buy_access' }]] } }
        );
        return;
      }

      await this.bot!.sendMessage(chatId,
        '\u23F3 TxID received. Verifying on blockchain...\n\n`' + txHash.substring(0, 20) + '...`',
        { parse_mode: 'Markdown' }
      );

      // Update the order with the TxID for the background verifier to pick up
      await prisma.payment.update({
        where: { id: openOrder.id },
        data: { txHash, status: 'DETECTED' },
      });

      logger.success(`Manual TxID submitted for order ${openOrder.id}: ${txHash}`);

    } catch (error: any) {
      logger.error('Handle TxID submission error:', error.message);
      await this.bot!.sendMessage(chatId, '\u274C Error processing TxID. Please contact support.');
    }
  }

  // Blockchain verification functions — UNCHANGED
  private async verifyTronTransaction(txHash: string, expectedWallet: string, expectedAmount: number): Promise<{ confirmed: boolean; amount: number; confirmations: number }> {
    try {
      const response = await axios.get(`https://api.trongrid.io/v1/transactions/${txHash}/events`);

      if (!response.data || !response.data.data) {
        return { confirmed: false, amount: 0, confirmations: 0 };
      }

      const transferEvent = response.data.data.find((event: any) =>
        event.event_name === 'Transfer'
      );

      if (!transferEvent) {
        return { confirmed: false, amount: 0, confirmations: 0 };
      }

      const toAddress = transferEvent.result?.to;
      if (toAddress !== expectedWallet) {
        return { confirmed: false, amount: 0, confirmations: 0 };
      }

      const amount = parseInt(transferEvent.result?.value || '0') / 1000000;

      if (amount < expectedAmount * 0.99) {
        return { confirmed: false, amount, confirmations: 0 };
      }

      const txInfoResponse = await axios.get(`https://api.trongrid.io/wallet/gettransactioninfobyid?value=${txHash}`);
      const confirmations = txInfoResponse.data?.blockNumber ? 1 : 0;

      return { confirmed: confirmations > 0, amount, confirmations };

    } catch (error: any) {
      logger.error('Verify Tron transaction error:', error.message);
      return { confirmed: false, amount: 0, confirmations: 0 };
    }
  }

  private async verifyBtcTransaction(txHash: string, expectedWallet: string, expectedAmount: number): Promise<{ confirmed: boolean; amount: number; confirmations: number }> {
    try {
      const response = await axios.get(`https://blockstream.info/api/tx/${txHash}`);

      if (!response.data) {
        return { confirmed: false, amount: 0, confirmations: 0 };
      }

      const output = response.data.vout.find((vout: any) =>
        vout.scriptpubkey_address === expectedWallet
      );

      if (!output) {
        return { confirmed: false, amount: 0, confirmations: 0 };
      }

      const amount = output.value / 100000000;

      if (amount < expectedAmount * 0.99) {
        return { confirmed: false, amount, confirmations: 0 };
      }

      const statusResponse = await axios.get(`https://blockstream.info/api/tx/${txHash}/status`);
      const confirmations = statusResponse.data?.block_height ?
        await this.getBtcCurrentHeight() - statusResponse.data.block_height + 1 : 0;

      return { confirmed: confirmations >= 3, amount, confirmations };

    } catch (error: any) {
      logger.error('Verify BTC transaction error:', error.message);
      return { confirmed: false, amount: 0, confirmations: 0 };
    }
  }

  private async getBtcCurrentHeight(): Promise<number> {
    try {
      const response = await axios.get('https://blockstream.info/api/blocks/tip/height');
      return parseInt(response.data);
    } catch {
      return 0;
    }
  }

  private startVerificationJob() {
    this.verificationInterval = setInterval(async () => {
      await this.verifyPendingPayments();
    }, 2 * 60 * 1000);

    logger.info('Payment verification job started (runs every 2 minutes)');
  }

  private async verifyPendingPayments() {
    try {
      // Check both PENDING (old flow) and DETECTED (new flow — TxID submitted manually or by watcher)
      const pendingPayments = await prisma.payment.findMany({
        where: {
          status: { in: ['PENDING', 'DETECTED'] },
          txHash: { not: null },
        },
        include: {
          user: true,
        },
      });

      if (pendingPayments.length === 0) return;

      logger.info(`Verifying ${pendingPayments.length} pending payments...`);

      const settings = await prisma.adminSettings.findUnique({
        where: { id: 'singleton' },
      });

      if (!settings) {
        logger.warn('Admin settings not found, skipping verification');
        return;
      }

      for (const payment of pendingPayments) {
        if (!payment.txHash) continue;

        let result: { confirmed: boolean; amount: number; confirmations: number };

        // Use the amount stored at payment submission time, not current price
        const expectedAmount = payment.amount;

        if (payment.currency === 'USDT') {
          result = await this.verifyTronTransaction(
            payment.txHash,
            settings.usdtWallet || '',
            expectedAmount
          );
        } else {
          result = await this.verifyBtcTransaction(
            payment.txHash,
            settings.btcWallet || '',
            expectedAmount
          );
        }

        if (result.confirmed) {
          await this.confirmPayment(payment, result.amount);
        }
      }

    } catch (error: any) {
      logger.error('Verify pending payments error:', error.message);
    }
  }

  // CHANGE 8: Updated confirmPayment — admin notification + invoice message edit
  private async confirmPayment(payment: any, amount: number) {
    try {
      // Update payment status
      await prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: 'CONFIRMED',
          confirmedAt: new Date(),
          confirmedBy: 'FionaBot',
          amount,
        },
      });

      // Calculate expiry date
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + (payment.subscriptionMonths * 30));

      // Update or create subscription
      await prisma.subscription.upsert({
        where: { userId: payment.userId },
        create: {
          userId: payment.userId,
          status: 'ACTIVE',
          isLifetime: false,
          expiresAt,
        },
        update: {
          status: 'ACTIVE',
          expiresAt,
        },
      });

      const user = payment.user;
      let generatedPassword: string | null = null;

      if (!user.password || user.status === 'PENDING') {
        generatedPassword = this.generatePassword();
        const hashedPassword = await bcrypt.hash(generatedPassword, 10);

        await prisma.user.update({
          where: { id: user.id },
          data: {
            password: hashedPassword,
            status: 'ACTIVE',
            approvedAt: new Date(),
            approvedBy: 'FionaBot',
          },
        });

        const downloadToken = await prisma.downloadToken.create({
          data: {
            userId: user.id,
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          },
        });

        const downloadUrl = `${process.env.APP_DOWNLOAD_URL || 'https://panel.fioona.org'}/download/${downloadToken.token}`;

        if (user.telegramChatId) {
          // Edit original invoice message if we have it
          if (payment.telegramMessageId) {
            try {
              await this.bot!.editMessageText(
                '\u2705 Invoice Completed\n\n\uD83D\uDCE6 Product: FIONA Agent Access\n\uD83D\uDCC5 Plan: 1 Month\n\n\uD83D\uDCB3 Status: \u2705 Confirmed\n\n\uD83C\uDF89 Your account is ready! Check the message below for your login details.',
                { chat_id: parseInt(user.telegramChatId), message_id: payment.telegramMessageId }
              );
            } catch (e: any) {}
          }

          // Send credentials
          await this.bot!.sendMessage(parseInt(user.telegramChatId),
            '\u2705 Payment Confirmed!\n\nYour FIONA account is ready:\n\uD83D\uDCE7 Email: ' + user.email + '\n\uD83D\uDD11 Password: `' + generatedPassword + '`\n\nDownload the desktop app:\n' + downloadUrl + '\n\n\uD83D\uDD12 This download link expires in 24 hours.',
            { parse_mode: 'Markdown' }
          );
        }

        logger.success(`Payment confirmed for NEW user: ${user.email} - Credentials sent`);

        // Admin notification
        try {
          const adminChatId = process.env.ADMIN_TELEGRAM_CHAT_ID;
          const bToken = process.env.FIOONA_BOT_TOKEN;
          if (adminChatId && bToken) {
            await fetch(`https://api.telegram.org/bot${bToken}/sendMessage`, {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ chat_id: adminChatId, text: `\u2705 Auto-confirmed!\n\uD83D\uDCE7 ${user.email}\n\uD83D\uDCB0 ${amount} ${payment.currency}` }),
            });
          }
        } catch (e: any) { logger.error('Admin notify err:', e.message); }

      } else {
        // Existing user renewal
        if (user.telegramChatId) {
          if (payment.telegramMessageId) {
            try {
              await this.bot!.editMessageText(
                '\u2705 Invoice Completed\n\n\uD83D\uDCE6 Product: FIONA Agent Access\n\uD83D\uDCC5 Plan: 1 Month\n\n\uD83D\uDCB3 Status: \u2705 Confirmed\n\n\uD83C\uDF89 Subscription renewed!',
                { chat_id: parseInt(user.telegramChatId), message_id: payment.telegramMessageId }
              );
            } catch (e: any) {}
          }

          await this.bot!.sendMessage(parseInt(user.telegramChatId),
            '\u2705 Payment Confirmed!\n\nYour subscription has been renewed.\n\u2728 Active until: ' + expiresAt.toLocaleDateString()
          );
        }

        logger.success(`Payment confirmed for existing user: ${user.email} - Subscription renewed`);

        // Admin notification
        try {
          const adminChatId = process.env.ADMIN_TELEGRAM_CHAT_ID;
          const bToken = process.env.FIOONA_BOT_TOKEN;
          if (adminChatId && bToken) {
            await fetch(`https://api.telegram.org/bot${bToken}/sendMessage`, {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ chat_id: adminChatId, text: `\u2705 Auto-confirmed!\n\uD83D\uDCE7 ${user.email}\n\uD83D\uDCB0 ${amount} ${payment.currency}` }),
            });
          }
        } catch (e: any) { logger.error('Admin notify err:', e.message); }
      }

    } catch (error: any) {
      logger.error('Confirm payment error:', error.message);
    }
  }

  private generatePassword(): string {
    const chars = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let password = '';
    for (let i = 0; i < 12; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return password;
  }

  stop() {
    if (this.verificationInterval) {
      clearInterval(this.verificationInterval);
    }
    // Clear all watchers and timers
    this.addressWatchers.forEach(w => clearInterval(w));
    this.addressWatchers.clear();
    this.orderTimeouts.forEach(t => clearTimeout(t));
    this.orderTimeouts.clear();
    if (this.bot) {
      this.bot.stopPolling();
    }
    logger.info('Fioona Bot stopped');
  }
}

export default new FionaBotService();
