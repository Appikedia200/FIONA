import prisma from '../config/database';
import { logger } from '../utils/logger.util';
import axios from 'axios';
import bcrypt from 'bcryptjs';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const TelegramBotModule = require('node-telegram-bot-api');
const TelegramBot = TelegramBotModule.default ?? TelegramBotModule;

class FionaBotService {
  private bot: any = null;
  private userCurrency: Map<string, string> = new Map(); // chatId -> last selected currency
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

    // /start command
    this.bot.onText(/\/start/, async (msg: any) => {
      const chatId = msg.chat.id;
      
      await this.bot!.sendMessage(chatId, 
        '👋 Welcome to Fioona Bot\n' +
        'Your gateway to the FIONA platform.\n\n' +
        'What would you like to do?',
        {
          reply_markup: {
            inline_keyboard: [
              [{ text: '💳 Buy Access', callback_data: 'buy_access' }],
              [{ text: '📞 Contact Support', callback_data: 'contact_support' }],
            ],
          },
        }
      );
    });

    // Callback query handler
    this.bot.on('callback_query', async (query: any) => {
      if (!query.data || !query.message) return;

      const chatId = query.message.chat.id;
      const data = query.data;

      await this.bot!.answerCallbackQuery(query.id);

      if (data === 'buy_access') {
        await this.bot!.sendMessage(chatId, 
          'Select your payment method:',
          {
            reply_markup: {
              inline_keyboard: [
                [{ text: '🟡 USDT (TRC20)', callback_data: 'pay_usdt' }],
                [{ text: '🟠 BTC', callback_data: 'pay_btc' }],
              ],
            },
          }
        );
      } else if (data === 'pay_usdt') {
        this.userCurrency.set(chatId.toString(), 'USDT');
        await this.showPaymentInstructions(chatId, 'USDT');
      } else if (data === 'pay_btc') {
        this.userCurrency.set(chatId.toString(), 'BTC');
        await this.showPaymentInstructions(chatId, 'BTC');
      } else if (data === 'contact_support') {
        await this.bot!.sendMessage(chatId, 
          '📞 Contact Support\n' +
          'Reach out to our team for help:\n' +
          '@FIONASupport'
        );
      }
    });

    // Text message handler (TxID submission or email)
    this.bot.on('message', async (msg: any) => {
      if (!msg.text || msg.text.startsWith('/')) return;

      const chatId = msg.chat.id;
      const text = msg.text.trim();

      // Check if it looks like a transaction hash (32-64 hex characters)
      const isTxHash = /^[a-fA-F0-9]{32,64}$/.test(text);

      if (isTxHash) {
        await this.handleTxIdSubmission(chatId, text, msg.from?.username);
      }
    });
  }

  private async showPaymentInstructions(chatId: number, currency: string) {
    try {
      // Fetch admin settings
      const settings = await prisma.adminSettings.findUnique({
        where: { id: 'singleton' },
      });

      if (!settings) {
        await this.bot!.sendMessage(chatId, '❌ Payment system not configured yet. Please contact support.');
        return;
      }

      let address: string;
      let amount: number;
      let network: string;

      if (currency === 'USDT') {
        address = settings.usdtWallet || 'Not configured';
        amount = settings.priceUsdt;
        network = 'USDT TRON (TRC20)';
      } else {
        address = settings.btcWallet || 'Not configured';
        amount = settings.priceBtc;
        network = 'BTC';
      }

      const message = 
        '🛒 Order Summary\n\n' +
        '📦 Product: FIONA Agent Access\n' +
        '📅 Plan: 1 Month\n' +
        `💳 Pay with: ${network}\n` +
        `📬 Address: \`${address}\`\n` +
        `💰 Amount: ${amount}${currency === 'BTC' ? ' BTC' : ''}\n\n` +
        'After paying, send your TxID here and we will verify automatically.\n\n' +
        '⚠️ Send the exact amount to the exact address.';

      await this.bot!.sendMessage(chatId, message, { parse_mode: 'Markdown' });
    } catch (error: any) {
      logger.error('Show payment instructions error:', error.message);
      await this.bot!.sendMessage(chatId, '❌ Error loading payment info. Please try again.');
    }
  }

  private async handleTxIdSubmission(chatId: number, txHash: string, username?: string) {
    try {
      const chatIdStr = chatId.toString();
      
      // Check if user is already linked
      let user = await prisma.user.findUnique({
        where: { telegramChatId: chatIdStr },
      });

      if (!user) {
        // Ask for email
        await this.bot!.sendMessage(chatId, 
          '📧 What email would you like to register with?\n' +
          'Please send your email address:'
        );

        // Set up one-time listener for email
        const emailHandler = async (msg: any) => {
          if (msg.chat.id !== chatId || !msg.text) return;

          const email = msg.text.trim();

          // Validate email format
          if (!email.includes('@')) {
            await this.bot!.sendMessage(chatId, '❌ Invalid email format. Please try again.');
            return;
          }

          // Remove this handler
          this.bot!.removeListener('message', emailHandler);

          // Create or link user
          await this.createUserAndPayment(chatId, chatIdStr, username, email, txHash);
        };

        this.bot!.on('message', emailHandler);
        return;
      }

      // User already exists, create payment record
      await this.createPaymentRecord(user.id, user.email, txHash, chatId);

    } catch (error: any) {
      logger.error('Handle TxID submission error:', error.message);
      await this.bot!.sendMessage(chatId, '❌ Error processing your transaction. Please contact support.');
    }
  }

  private async createUserAndPayment(chatId: number, chatIdStr: string, username: string | undefined, email: string, txHash: string) {
    try {
      // Check if email already exists
      let user = await prisma.user.findUnique({ where: { email } });

      if (user) {
        // Link telegram to existing user
        user = await prisma.user.update({
          where: { id: user.id },
          data: {
            telegramChatId: chatIdStr,
            telegramUsername: username,
          },
        });
      } else {
        // Create new user (no password yet - will be generated after payment confirmation)
        user = await prisma.user.create({
          data: {
            email,
            password: '', // Will be set after payment confirmation
            role: 'TECHNICIAN',
            status: 'PENDING',
            telegramChatId: chatIdStr,
            telegramUsername: username,
          },
        });

        // Create pending subscription
        await prisma.subscription.create({
          data: {
            userId: user.id,
            status: 'PENDING',
            isLifetime: false,
          },
        });
      }

      await this.createPaymentRecord(user.id, email, txHash, chatId);

    } catch (error: any) {
      logger.error('Create user and payment error:', error.message);
      await this.bot!.sendMessage(chatId, '❌ Error creating account. Please contact support.');
    }
  }

  private async createPaymentRecord(userId: string, email: string, txHash: string, chatId: number) {
    try {
      const currency = this.userCurrency.get(chatId.toString()) || 'USDT';

      // Create payment record
      await prisma.payment.create({
        data: {
          userId,
          amount: currency === 'USDT' ? 50 : 0.0005,
          currency,
          txHash,
          status: 'PENDING',
          subscriptionMonths: 1,
        },
      });

      await this.bot!.sendMessage(chatId, 
        '✅ Transaction received!\n\n' +
        `📧 Email: ${email}\n` +
        `🔗 TxID: ${txHash.substring(0, 16)}...\n\n` +
        '⏳ Your payment is being verified on the blockchain.\n' +
        'This usually takes 2-5 minutes.\n\n' +
        'You will be notified once confirmed.'
      );

      logger.success(`Payment submission from ${email}: ${txHash} (${currency})`);

    } catch (error: any) {
      logger.error('Create payment record error:', error.message);
      await this.bot!.sendMessage(chatId, '❌ Error saving payment. Please contact support with your TxID.');
    }
  }

  // Blockchain verification functions
  private async verifyTronTransaction(txHash: string, expectedWallet: string, expectedAmount: number): Promise<{ confirmed: boolean; amount: number; confirmations: number }> {
    try {
      const response = await axios.get(`https://api.trongrid.io/v1/transactions/${txHash}/events`);
      
      if (!response.data || !response.data.data) {
        return { confirmed: false, amount: 0, confirmations: 0 };
      }

      // Find Transfer event
      const transferEvent = response.data.data.find((event: any) => 
        event.event_name === 'Transfer'
      );

      if (!transferEvent) {
        return { confirmed: false, amount: 0, confirmations: 0 };
      }

      // Check if recipient matches
      const toAddress = transferEvent.result?.to;
      if (toAddress !== expectedWallet) {
        return { confirmed: false, amount: 0, confirmations: 0 };
      }

      // USDT has 6 decimals
      const amount = parseInt(transferEvent.result?.value || '0') / 1000000;

      // Check if amount matches (allow 1% variance)
      if (amount < expectedAmount * 0.99) {
        return { confirmed: false, amount, confirmations: 0 };
      }

      // Check transaction info for confirmations
      const txInfoResponse = await axios.get(`https://api.trongrid.io/wallet/gettransactioninfobyid?value=${txHash}`);
      const confirmations = txInfoResponse.data?.blockNumber ? 1 : 0; // Simplified - Tron has fast finality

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

      // Find output matching our wallet
      const output = response.data.vout.find((vout: any) => 
        vout.scriptpubkey_address === expectedWallet
      );

      if (!output) {
        return { confirmed: false, amount: 0, confirmations: 0 };
      }

      // BTC amount in satoshis, convert to BTC
      const amount = output.value / 100000000;

      // Check if amount matches (allow 1% variance)
      if (amount < expectedAmount * 0.99) {
        return { confirmed: false, amount, confirmations: 0 };
      }

      // Get confirmations from status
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

  // Background verification job
  private startVerificationJob() {
    // Run every 2 minutes
    this.verificationInterval = setInterval(async () => {
      await this.verifyPendingPayments();
    }, 2 * 60 * 1000);

    logger.info('Payment verification job started (runs every 2 minutes)');
  }

  private async verifyPendingPayments() {
    try {
      const pendingPayments = await prisma.payment.findMany({
        where: {
          status: 'PENDING',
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

        if (payment.currency === 'USDT') {
          result = await this.verifyTronTransaction(
            payment.txHash,
            settings.usdtWallet || '',
            settings.priceUsdt
          );
        } else {
          result = await this.verifyBtcTransaction(
            payment.txHash,
            settings.btcWallet || '',
            settings.priceBtc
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

      // Check if user needs password
      const user = payment.user;
      let generatedPassword: string | null = null;

      if (!user.password || user.status === 'PENDING') {
        // Generate random password
        generatedPassword = this.generatePassword();
        const hashedPassword = await bcrypt.hash(generatedPassword, 10);

        // Update user
        await prisma.user.update({
          where: { id: user.id },
          data: {
            password: hashedPassword,
            status: 'ACTIVE',
            approvedAt: new Date(),
            approvedBy: 'FionaBot',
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

        // Send credentials to user
        if (user.telegramChatId) {
          await this.bot!.sendMessage(parseInt(user.telegramChatId), 
            '✅ Payment Confirmed!\n\n' +
            'Your FIONA account is ready:\n' +
            `📧 Email: ${user.email}\n` +
            `🔑 Password: \`${generatedPassword}\`\n\n` +
            'Download the desktop app:\n' +
            `${downloadUrl}\n\n` +
            '🔒 This download link expires in 24 hours.',
            { parse_mode: 'Markdown' }
          );
        }

        logger.success(`Payment confirmed for NEW user: ${user.email} - Credentials sent`);
      } else {
        // Existing user renewal
        if (user.telegramChatId) {
          await this.bot!.sendMessage(parseInt(user.telegramChatId), 
            '✅ Payment Confirmed!\n\n' +
            'Your subscription has been renewed.\n' +
            `✨ Active until: ${expiresAt.toLocaleDateString()}`
          );
        }

        logger.success(`Payment confirmed for existing user: ${user.email} - Subscription renewed`);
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

  async notifyConfirmedPayment(paymentId: string) {
    try {
      const payment = await prisma.payment.findUnique({
        where: { id: paymentId },
        include: { user: true },
      });

      if (!payment || !payment.user) {
        logger.warn(`Payment ${paymentId} not found for notification`);
        return;
      }

      const user = payment.user;
      if (!user.telegramChatId) {
        logger.info(`User ${user.email} has no Telegram chat ID for notification`);
        return;
      }

      // Calculate expiry date
      const subscription = await prisma.subscription.findUnique({
        where: { userId: user.id },
      });

      const expiresAt = subscription?.expiresAt 
        ? subscription.expiresAt.toLocaleDateString()
        : 'Unknown';

      await this.bot!.sendMessage(parseInt(user.telegramChatId), 
        '✅ Payment Confirmed by Admin!\n\n' +
        'Your subscription has been activated.\n' +
        `✨ Active until: ${expiresAt}\n\n` +
        'You can now use the FIONA desktop app.'
      );

      logger.success(`Sent payment confirmation notification to ${user.email}`);
    } catch (error: any) {
      logger.error('Notify confirmed payment error:', error.message);
      throw error;
    }
  }

  async notifyRejectedPayment(paymentId: string) {
    try {
      const payment = await prisma.payment.findUnique({
        where: { id: paymentId },
        include: { user: true },
      });

      if (!payment || !payment.user) {
        logger.warn(`Payment ${paymentId} not found for notification`);
        return;
      }

      const user = payment.user;
      if (!user.telegramChatId) {
        logger.info(`User ${user.email} has no Telegram chat ID for notification`);
        return;
      }

      await this.bot!.sendMessage(parseInt(user.telegramChatId), 
        '❌ Payment Rejected\n\n' +
        'Your payment submission was reviewed and rejected.\n' +
        `Transaction: ${payment.txHash}\n\n` +
        'Please check your transaction details and submit again, or contact support.'
      );

      logger.success(`Sent payment rejection notification to ${user.email}`);
    } catch (error: any) {
      logger.error('Notify rejected payment error:', error.message);
      throw error;
    }
  }

  stop() {
    if (this.verificationInterval) {
      clearInterval(this.verificationInterval);
    }
    if (this.bot) {
      this.bot.stopPolling();
    }
    logger.info('Fioona Bot stopped');
  }
}

export default new FionaBotService();
