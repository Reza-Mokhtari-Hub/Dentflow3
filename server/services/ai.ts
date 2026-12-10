import { GoogleGenAI, Type } from "@google/genai";
import type { AiSettings, ServiceItem, SiteSettings } from "../../src/types";
import { formatToman } from "../../src/lib/format";
import { sanitizeHtmlContent } from "./sanitize";

function createAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
}

function buildRuleBasedReply(
  message: string,
  siteSettings: SiteSettings,
  services: ServiceItem[]
): string {
  const q = message.trim();

  if (q.includes("قیمت") || q.includes("هزینه") || q.includes("تعرفه") || q.includes("چقدر")) {
    const summary = services
      .filter((s) => s.active)
      .slice(0, 5)
      .map((s) => `• ${s.title}: از ${formatToman(s.priceFrom)}`)
      .join("\n");
    return `حدود تعرفه برخی از خدمات پرطرفدار ${siteSettings.clinicName}:\n${summary}\n\nبرای برآورد دقیق پس از معاینه، می‌توانید نوبت مشاوره رزرو کنید یا با شماره ${siteSettings.phone} تماس بگیرید.`;
  }

  if (q.includes("قسط") || q.includes("اقساط") || q.includes("پرداخت")) {
    return `${siteSettings.installmentDescription}\n\nهمچنین می‌توانید در صفحه «تعرفه و اقساط» مبلغ اقساط ماهانه خود را به‌صورت دقیق محاسبه کنید.`;
  }

  if (q.includes("آدرس") || q.includes("ساعت") || q.includes("کجا") || q.includes("تماس")) {
    return `نشانی کلینیک: ${siteSettings.address}\nساعات کاری: ${siteSettings.workingHoursText}\nشماره تماس: ${siteSettings.phone}`;
  }

  if (q.includes("نوبت") || q.includes("رزرو") || q.includes("وقت")) {
    return "برای رزرو آنلاین نوبت کافی است وارد بخش «رزرو نوبت» شوید، خدمت و پزشک مورد نظر و زمان دلخواه را انتخاب کنید تا کد رهگیری آنی دریافت نمایید.";
  }

  if (q.includes("درد") || q.includes("ترس") || q.includes("بیهوشی") || q.includes("آرام")) {
    return "در کلینیک دنت‌فلو با استفاده از بی‌حسی موضعی مدرن و تکنیک‌های کم‌تهاجمی، درمان‌ها با کمترین ناراحتی ممکن انجام می‌شوند. لطفاً پیش از شروع درمان نگرانی خود را با پزشک در میان بگذارید.";
  }

  return `ممنون از پیام شما. در ${siteSettings.clinicName} خدمات تخصصی ایمپلنت، لمینت سرامیکی، کامپوزیت، ارتودنسی و درمان ریشه ارائه می‌شود. برای راهنمایی دقیق‌تر درباره خدمت مورد نظرتان بپرسید یا از بخش رزرو نوبت وقت معاینه بگیرید.`;
}

export interface ChatTurnInput {
  role: "user" | "model";
  text: string;
}

export async function generateChatReply(params: {
  message: string;
  history: ChatTurnInput[];
  aiSettings: AiSettings;
  siteSettings: SiteSettings;
  services: ServiceItem[];
}): Promise<{ reply: string; isFallback: boolean }> {
  const ai = createAiClient();
  if (!ai) {
    return {
      reply: buildRuleBasedReply(params.message, params.siteSettings, params.services),
      isFallback: true
    };
  }

  const serviceContext = params.services
    .filter((s) => s.active)
    .map((s) => `- ${s.title} (شروع از ${formatToman(s.priceFrom)}، مدت حدود ${s.durationMinutes} دقیقه)`)
    .join("\n");

  const systemInstruction = `${params.aiSettings.systemPrompt}

اطلاعات رسمی کلینیک (فقط از همین داده‌ها استفاده کن و عدد غیرواقعی نساز):
- نام کلینیک: ${params.siteSettings.clinicName}
- نشانی: ${params.siteSettings.address}
- تلفن: ${params.siteSettings.phone}
- ساعات کاری: ${params.siteSettings.workingHoursText}
- شرایط اقساط: ${params.siteSettings.installmentDescription}
- خدمات فعال:
${serviceContext}

قوانین پاسخ‌گویی:
- همیشه به زبان فارسی محترمانه، علمی و واقعی پاسخ بده.
- از وعده‌های درمانی غیرواقعی (مثل ۱۰۰٪ بدون درد یا تضمین قطعی) پرهیز کن.
- یادآوری کن که تشخیص قطعی نیازمند معاینه حضوری است.`;

  const contents = [
    ...params.history.slice(-10).map((turn) => ({
      role: turn.role,
      parts: [{ text: turn.text }]
    })),
    {
      role: "user" as const,
      parts: [{ text: params.message }]
    }
  ];

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents,
    config: {
      systemInstruction
    }
  });

  const text = response.text?.trim();
  if (!text) {
    throw new Error("پاسخی از سرویس هوش مصنوعی دریافت نشد.");
  }

  return { reply: text, isFallback: false };
}

export interface GeneratedArticleDraft {
  title: string;
  excerpt: string;
  category: string;
  readTimeMinutes: number;
  content: string;
  tags: string[];
  isFallback: boolean;
}

export async function generateArticleDraft(params: {
  topic: string;
  category: string;
  keywords?: string;
  tone: "specialized" | "friendly" | "simple";
  length: "short" | "medium" | "long";
}): Promise<GeneratedArticleDraft> {
  const ai = createAiClient();
  if (!ai) {
    const fallbackHtml = sanitizeHtmlContent(
      `<h2>آشنایی با ${params.topic}</h2>
<p>مراقبت اصولی از سلامت دهان و دندان نقش مهمی در پیشگیری از درمان‌های پیچیده دارد. در این راهنما با نکات کلیدی درباره <strong>${params.topic}</strong> آشنا می‌شوید.</p>
<h3>نکات مهم و مراقبتی</h3>
<ul>
<li>معاینه دوره‌ای هر شش ماه یک‌بار توسط دندانپزشک</li>
<li>رعایت بهداشت روزانه شامل مسواک صحیح و نخ دندان</li>
<li>پیگیری علائم اولیه مانند حساسیت یا خونریزی لثه</li>
</ul>
<h3>جمع‌بندی</h3>
<p>برای دریافت برنامه درمانی متناسب با شرایط دندانی خود، می‌توانید با کلینیک دندانپزشکی دنت‌فلو مشاوره حضوری داشته باشید.</p>`
    );

    return {
      title: `راهنمای علمی ${params.topic}`,
      excerpt: `بررسی تخصصی نکات کاربردی، مراقبت‌ها و مراحل ${params.topic} به زبان ساده و علمی برای مراجعین کلینیک دنت‌فلو.`,
      category: params.category || "سلامت دهان",
      readTimeMinutes: 4,
      content: fallbackHtml,
      tags: [params.category || "سلامت دهان", "دندانپزشکی"],
      isFallback: true
    };
  }

  const wordTarget = params.length === "short" ? 350 : params.length === "long" ? 950 : 650;
  const toneLabel =
    params.tone === "friendly" ? "صمیمی و دلگرم‌کننده" : params.tone === "simple" ? "ساده و روان برای عموم" : "علمی، دقیق و حرفه‌ای";

  const prompt = `یک مقاله آموزشی دندانپزشکی باکیفیت به زبان فارسی درباره موضوع «${params.topic}» بنویس.
دسته‌بندی: ${params.category}
کلمات کلیدی: ${params.keywords || params.topic}
لحن: ${toneLabel}
طول تقریبی: حدود ${wordTarget} کلمه.

نکات:
- از ادعاهای اغراق‌آمیز پزشکی (مثل ۱۰۰٪ بدون درد یا تضمین قطعی) پرهیز کن.
- در فیلد content فقط تگ‌های داخلی HTML مجاز (<h2>, <h3>, <p>, <ul>, <li>, <strong>) استفاده کن و هیچ تگ script یا style نگذار.`;

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          excerpt: { type: Type.STRING },
          category: { type: Type.STRING },
          readTimeMinutes: { type: Type.INTEGER },
          tags: { type: Type.ARRAY, items: { type: Type.STRING } },
          content: { type: Type.STRING }
        },
        required: ["title", "excerpt", "category", "readTimeMinutes", "tags", "content"]
      }
    }
  });

  const raw = JSON.parse(response.text || "{}") as Partial<GeneratedArticleDraft>;

  return {
    title: raw.title || `راهنمای ${params.topic}`,
    excerpt: raw.excerpt || params.topic,
    category: raw.category || params.category,
    readTimeMinutes: Number(raw.readTimeMinutes) || 5,
    tags: Array.isArray(raw.tags) ? raw.tags.slice(0, 6) : [params.category],
    content: sanitizeHtmlContent(raw.content || "<p>پیش‌نویس آماده نشد.</p>"),
    isFallback: false
  };
}
