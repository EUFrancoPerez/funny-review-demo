import nodemailer from 'nodemailer';
import type { Logger } from '../lib/logger';

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface Mailer {
  send(message: EmailMessage): Promise<void>;
}

export function createSmtpMailer(options: { smtpUrl: string; from: string }): Mailer {
  const transport = nodemailer.createTransport(options.smtpUrl);
  return {
    async send(message) {
      await transport.sendMail({ from: options.from, ...message });
    },
  };
}

/** Development fallback when no SMTP_URL is configured: logs instead of sending. */
export function createLogMailer(logger: Logger): Mailer {
  return {
    async send(message) {
      logger.info('mailer.skipped_send', { to: message.to, subject: message.subject });
    },
  };
}
