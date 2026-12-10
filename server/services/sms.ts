export interface SendSmsResult {
  sent: boolean;
  simulated: boolean;
}

export async function sendSms(phone: string, message: string): Promise<SendSmsResult> {
  const provider = (process.env.SMS_PROVIDER || "none").trim().toLowerCase();
  const apiKey = process.env.SMS_API_KEY?.trim();
  const sender = process.env.SMS_SENDER?.trim();

  if (provider === "none" || !apiKey) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`[DentFlow Dev SMS] To: ${phone} | Message: ${message}`);
    }
    return { sent: true, simulated: true };
  }

  try {
    if (provider === "kavenegar") {
      const url = new URL(`https://api.kavenegar.com/v1/${encodeURIComponent(apiKey)}/sms/send.json`);
      url.searchParams.set("receptor", phone);
      url.searchParams.set("message", message);
      if (sender) url.searchParams.set("sender", sender);
      const res = await fetch(url.toString(), { method: "POST" });
      return { sent: res.ok, simulated: false };
    }

    if (provider === "smsir") {
      const res = await fetch("https://api.sms.ir/v1/send/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-KEY": apiKey
        },
        body: JSON.stringify({
          lineNumber: sender ? Number(sender) : undefined,
          messageText: message,
          mobiles: [phone]
        })
      });
      return { sent: res.ok, simulated: false };
    }

    return { sent: false, simulated: false };
  } catch (err) {
    console.error("[DentFlow SMS] Failed to send SMS:", (err as Error).message);
    return { sent: false, simulated: false };
  }
}
