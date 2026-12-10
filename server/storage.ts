import crypto from "crypto";
import { getSessionSecret } from "./auth";
import { ensurePersistenceMode, getMemoryStore } from "./db";
import { Config, PrivateFile } from "./models";
import { defaultIntegrationsConfig } from "./seed";
import type { IntegrationSettingsRecord, PrivateFileRecord } from "./types";

export async function loadIntegrationsConfig(): Promise<IntegrationSettingsRecord> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    const doc = await Config.findOne({ key: "integrationsConfig" }).lean();
    if (doc?.value && typeof doc.value === "object") {
      return { ...defaultIntegrationsConfig, ...(doc.value as IntegrationSettingsRecord) };
    }
    return { ...defaultIntegrationsConfig };
  }
  return { ...defaultIntegrationsConfig, ...getMemoryStore().configs.integrationsConfig };
}

export async function saveIntegrationsConfig(next: IntegrationSettingsRecord): Promise<IntegrationSettingsRecord> {
  const clean: IntegrationSettingsRecord = {
    ...next,
    updatedAt: new Date().toISOString(),
  };
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    await Config.findOneAndUpdate({ key: "integrationsConfig" }, { key: "integrationsConfig", value: clean }, { upsert: true });
  } else {
    getMemoryStore().configs.integrationsConfig = clean;
  }
  return clean;
}

export function maskIntegrationSecrets(cfg: IntegrationSettingsRecord): IntegrationSettingsRecord {
  const envSmtpUser = (process.env.GMAIL_USER || "").trim();
  const maskedSmtp = envSmtpUser
    ? `${envSmtpUser.slice(0, 2)}***@${envSmtpUser.split("@")[1] || "gmail.com"}`
    : cfg.smtpUserMasked || "";

  return {
    emailEnabled: cfg.emailEnabled,
    smtpUserMasked: maskedSmtp,
    smsProvider: cfg.smsProvider,
    smsWebhookUrl: cfg.smsWebhookUrl || "",
    smsApiKeySet: Boolean(cfg.smsApiKey || process.env.SMS_API_KEY),
    whatsappProvider: cfg.whatsappProvider,
    whatsappWebhookUrl: cfg.whatsappWebhookUrl || "",
    whatsappTokenSet: Boolean(cfg.whatsappToken || process.env.WHATSAPP_API_TOKEN),
    storageProvider: cfg.storageProvider || "local_private",
    storageBucket: cfg.storageBucket || process.env.STORAGE_BUCKET || "",
    storageEndpoint: cfg.storageEndpoint || process.env.STORAGE_ENDPOINT || "",
    storageAccessKeySet: Boolean(cfg.storageAccessKey || process.env.STORAGE_ACCESS_KEY),
    updatedAt: cfg.updatedAt,
  };
}

export async function storePrivateClinicalFile(params: {
  fileName: string;
  mimeType: string;
  base64Data: string;
  patientId: string;
  category: PrivateFileRecord["category"];
  uploadedBy: string;
}): Promise<PrivateFileRecord> {
  const cfg = await loadIntegrationsConfig();
  const provider = cfg.storageProvider || "local_private";

  // External object storage providers require configured bucket/endpoint/credentials.
  // Until configured with external S3/Cloudinary credentials, private files persist inside DentFlow's private collection.
  const effectiveProvider: PrivateFileRecord["provider"] =
    provider !== "local_private" && (cfg.storageBucket || process.env.STORAGE_BUCKET)
      ? provider
      : "local_private";

  const record: PrivateFileRecord = {
    id: `PF-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`,
    fileName: params.fileName,
    mimeType: params.mimeType,
    base64Data: params.base64Data,
    patientId: params.patientId,
    category: params.category,
    provider: effectiveProvider,
    uploadedBy: params.uploadedBy,
    createdAt: new Date().toISOString(),
  };

  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    await new PrivateFile(record).save();
  } else {
    getMemoryStore().privateFiles.set(record.id, record);
  }

  return record;
}

export async function getPrivateClinicalFile(fileId: string): Promise<PrivateFileRecord | null> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    return (await PrivateFile.findOne({ id: fileId }, { _id: 0, __v: 0 }).lean()) as unknown as PrivateFileRecord | null;
  }
  return getMemoryStore().privateFiles.get(fileId) || null;
}

export async function listPatientPrivateFiles(patientId: string): Promise<Array<Omit<PrivateFileRecord, "base64Data">>> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    return (await PrivateFile.find({ patientId }, { _id: 0, __v: 0, base64Data: 0 }).lean()) as unknown as Array<
      Omit<PrivateFileRecord, "base64Data">
    >;
  }
  const out: Array<Omit<PrivateFileRecord, "base64Data">> = [];
  for (const item of getMemoryStore().privateFiles.values()) {
    if (item.patientId === patientId) {
      const { base64Data: _b, ...meta } = item;
      out.push(meta);
    }
  }
  return out;
}

export function createSignedPrivateFileUrl(fileId: string, patientId: string, ttlSeconds = 300): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${fileId}:${patientId}:${exp}`;
  const sig = crypto.createHmac("sha256", getSessionSecret()).update(payload).digest("base64url");
  return `/api/storage/private/${encodeURIComponent(fileId)}?exp=${exp}&sig=${encodeURIComponent(sig)}`;
}

export function verifySignedPrivateFileToken(fileId: string, patientId: string, expRaw: string, sig: string): boolean {
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  if (!sig) return false;
  const payload = `${fileId}:${patientId}:${exp}`;
  const expected = crypto.createHmac("sha256", getSessionSecret()).update(payload).digest("base64url");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
