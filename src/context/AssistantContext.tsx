import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from "react";
import { apiPost } from "../lib/api";
import { toast } from "../lib/toast";
import { chatRequestSchema } from "../schemas";
import { useClinic } from "./ClinicContext";

export interface AssistantMessage {
  id: string;
  role: "user" | "model";
  text: string;
  createdAt: string;
  isFallback?: boolean;
}

interface AssistantContextValue {
  assistantName: string;
  greeting: string;
  quickReplies: string[];
  aiEnabled: boolean;
  messages: AssistantMessage[];
  sending: boolean;
  error: string | null;
  lastFailedText: string | null;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  sendMessage: (rawText: string) => Promise<boolean>;
  retryLastMessage: () => Promise<void>;
  resetConversation: () => void;
}

const STORAGE_KEY = "df-assistant-history";

function loadStoredMessages(): AssistantMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is AssistantMessage => {
      if (typeof item !== "object" || item === null) return false;
      const candidate = item as Record<string, unknown>;
      return (
        typeof candidate.id === "string" &&
        (candidate.role === "user" || candidate.role === "model") &&
        typeof candidate.text === "string" &&
        typeof candidate.createdAt === "string"
      );
    });
  } catch {
    return [];
  }
}

function saveStoredMessages(messages: AssistantMessage[]): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-24)));
  } catch {
    // Ignore storage quota errors
  }
}

function makeMessageId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const AssistantContext = createContext<AssistantContextValue | null>(null);

export function AssistantProvider({ children }: { children: ReactNode }) {
  const { data } = useClinic();
  const [messages, setMessages] = useState<AssistantMessage[]>(() => loadStoredMessages());
  const [sending, setSending] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedText, setLastFailedText] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);

  const aiEnabled = data?.aiPublic.enabled ?? true;
  const assistantName = data?.aiPublic.assistantName || "دستیار هوشمند دنت‌فلو";
  const greeting =
    data?.aiPublic.greeting ||
    "سلام! من دستیار هوشمند کلینیک دندانپزشکی دنت‌فلو هستم. درباره خدمات درمانی، تعرفه‌ها، آمادگی قبل از ویزیت یا رزرو نوبت چطور می‌توانم کمکتان کنم؟";
  const quickReplies = useMemo(
    () =>
      data?.aiPublic.quickReplies && data.aiPublic.quickReplies.length > 0
        ? data.aiPublic.quickReplies
        : [
            "هزینه ایمپلنت دندان چقدر است؟",
            "تفاوت لمینت سرامیکی و کامپوزیت چیست؟",
            "چطور نوبت آنلاین رزرو کنم؟",
            "شرایط پرداخت اقساطی کلینیک چیست؟"
          ],
    [data?.aiPublic.quickReplies]
  );

  useEffect(() => {
    saveStoredMessages(messages);
  }, [messages]);

  const sendMessage = useCallback(
    async (rawText: string): Promise<boolean> => {
      if (sending) return false;
      const trimmed = rawText.trim();
      if (!trimmed) return false;

      if (!aiEnabled) {
        const msg = "دستیار هوشمند در حال حاضر غیرفعال است.";
        setError(msg);
        toast.error(msg);
        return false;
      }

      const historyPayload = messages
        .slice(-12)
        .map((m) => ({
          role: m.role,
          text: m.text.slice(0, 1950)
        }))
        .filter((m) => m.text.trim().length > 0);

      const validation = chatRequestSchema.safeParse({
        message: trimmed,
        history: historyPayload
      });

      if (!validation.success) {
        const firstErr = validation.error.issues[0]?.message || "متن پیام معتبر نیست.";
        setError(firstErr);
        toast.error(firstErr);
        return false;
      }

      const userMsg: AssistantMessage = {
        id: makeMessageId(),
        role: "user",
        text: validation.data.message,
        createdAt: new Date().toISOString()
      };

      setError(null);
      setLastFailedText(null);
      setMessages((prev) => [...prev, userMsg]);
      setSending(true);

      try {
        const result = await apiPost<{ reply: string; isFallback: boolean }>(
          "/api/public/chat",
          validation.data
        );

        const modelMsg: AssistantMessage = {
          id: makeMessageId(),
          role: "model",
          text: result.reply,
          createdAt: new Date().toISOString(),
          isFallback: result.isFallback
        };

        setMessages((prev) => [...prev, modelMsg]);
        return true;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "خطا در ارتباط با دستیار هوشمند. لطفاً دوباره تلاش کنید.";
        setError(message);
        setLastFailedText(validation.data.message);
        toast.error(message);
        return false;
      } finally {
        setSending(false);
      }
    },
    [aiEnabled, messages, sending]
  );

  const retryLastMessage = useCallback(async () => {
    if (!lastFailedText || sending) return;
    const textToRetry = lastFailedText;
    // Remove duplicate failed user turn at tail if it matches before retrying
    setMessages((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === "user" && last.text === textToRetry) {
        return prev.slice(0, -1);
      }
      return prev;
    });
    setError(null);
    setLastFailedText(null);
    setSending(true);
    try {
      const cleanHistory = messages
        .filter((m, idx) => !(idx === messages.length - 1 && m.role === "user" && m.text === textToRetry))
        .slice(-12)
        .map((m) => ({ role: m.role, text: m.text.slice(0, 1950) }));

      const userMsg: AssistantMessage = {
        id: makeMessageId(),
        role: "user",
        text: textToRetry,
        createdAt: new Date().toISOString()
      };
      setMessages((prev) => [...prev, userMsg]);

      const result = await apiPost<{ reply: string; isFallback: boolean }>("/api/public/chat", {
        message: textToRetry,
        history: cleanHistory
      });

      const modelMsg: AssistantMessage = {
        id: makeMessageId(),
        role: "model",
        text: result.reply,
        createdAt: new Date().toISOString(),
        isFallback: result.isFallback
      };
      setMessages((prev) => [...prev, modelMsg]);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "خطا در ارتباط با دستیار هوشمند. لطفاً دوباره تلاش کنید.";
      setError(message);
      setLastFailedText(textToRetry);
      toast.error(message);
    } finally {
      setSending(false);
    }
  }, [lastFailedText, messages, sending]);

  const resetConversation = useCallback(() => {
    setMessages([]);
    setError(null);
    setLastFailedText(null);
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  return (
    <AssistantContext.Provider
      value={{
        assistantName,
        greeting,
        quickReplies,
        aiEnabled,
        messages,
        sending,
        error,
        lastFailedText,
        drawerOpen,
        setDrawerOpen,
        sendMessage,
        retryLastMessage,
        resetConversation
      }}
    >
      {children}
    </AssistantContext.Provider>
  );
}

export function useAssistant(): AssistantContextValue {
  const ctx = useContext(AssistantContext);
  if (!ctx) {
    throw new Error("useAssistant must be used inside AssistantProvider");
  }
  return ctx;
}
