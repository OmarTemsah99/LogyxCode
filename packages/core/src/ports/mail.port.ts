export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text?: string;
  from?: string;
}

export interface MailPort {
  sendVerificationEmail(to: string, url: string, name?: string): Promise<void>;
  sendPasswordResetEmail(to: string, url: string, name?: string): Promise<void>;
  sendMail(message: MailMessage): Promise<void>;
}
