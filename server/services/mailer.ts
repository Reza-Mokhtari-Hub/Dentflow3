import nodemailer from "nodemailer";

export interface SendMailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export interface SendMailResult {
  sent: boolean;
  simulated: boolean;
}

export async function sendMail(input: SendMailInput): Promise<SendMailResult> {
  const host = process.env.SMTP_HOST?.trim() || "smtp.gmail.com";
  const port = Number(process.env.SMTP_PORT || "587");
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();

  if (!user || !pass) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`[DentFlow Dev Mailer] To: ${input.to} | Subject: ${input.subject}`);
      if (input.text) {
        console.info(`[DentFlow Dev Mailer] Text: ${input.text}`);
      }
    }
    return { sent: true, simulated: true };
  }

  try {
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass }
    });

    await transporter.sendMail({
      from: `"کلینیک دندانپزشکی دنت‌فلو" <${user}>`,
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text
    });

    return { sent: true, simulated: false };
  } catch (err) {
    console.error("[DentFlow Mailer] Failed to send email:", (err as Error).message);
    return { sent: false, simulated: false };
  }
}
