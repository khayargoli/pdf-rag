const DEFAULT_CHAT_PER_MINUTE = 20;
const DEFAULT_UPLOAD_PER_MINUTE = 10;
const DEFAULT_MAX_DOCUMENTS = 100;
const DEFAULT_MAX_STORAGE_MB = 1024;
const DEFAULT_MAX_CONVERSATION_MESSAGES = 20;
const DEFAULT_SIGNED_UPLOAD_EXPIRES_SEC = 600;

function positiveInt(raw: string | undefined, fallback: number, name: string): number {
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0 || !Number.isInteger(value)) {
    throw new Error(`${name} must be a positive integer`);
  }
  return value;
}

export function getRateLimitChatPerMinute(): number {
  return positiveInt(
    process.env.RATE_LIMIT_CHAT_PER_MINUTE,
    DEFAULT_CHAT_PER_MINUTE,
    "RATE_LIMIT_CHAT_PER_MINUTE",
  );
}

export function getRateLimitUploadPerMinute(): number {
  return positiveInt(
    process.env.RATE_LIMIT_UPLOAD_PER_MINUTE,
    DEFAULT_UPLOAD_PER_MINUTE,
    "RATE_LIMIT_UPLOAD_PER_MINUTE",
  );
}

export function getMaxDocumentsPerUser(): number {
  return positiveInt(
    process.env.MAX_DOCUMENTS_PER_USER,
    DEFAULT_MAX_DOCUMENTS,
    "MAX_DOCUMENTS_PER_USER",
  );
}

export function getMaxStorageMbPerUser(): number {
  return positiveInt(
    process.env.MAX_STORAGE_MB_PER_USER,
    DEFAULT_MAX_STORAGE_MB,
    "MAX_STORAGE_MB_PER_USER",
  );
}

export function getMaxStorageBytesPerUser(): number {
  return getMaxStorageMbPerUser() * 1024 * 1024;
}

export function getMaxConversationMessages(): number {
  return positiveInt(
    process.env.MAX_CONVERSATION_MESSAGES,
    DEFAULT_MAX_CONVERSATION_MESSAGES,
    "MAX_CONVERSATION_MESSAGES",
  );
}

export function getSignedUploadExpiresSec(): number {
  return positiveInt(
    process.env.SIGNED_UPLOAD_EXPIRES_SEC,
    DEFAULT_SIGNED_UPLOAD_EXPIRES_SEC,
    "SIGNED_UPLOAD_EXPIRES_SEC",
  );
}
