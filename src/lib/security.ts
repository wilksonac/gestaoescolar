import { prisma } from "@/lib/prisma";

export const MAX_BATCH_ENTRIES = 200;
export const MAX_TEXT_SHORT = 160;
export const MAX_TEXT_MEDIUM = 500;
export const MAX_TEXT_LONG = 4000;

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const globalForRateLimit = globalThis as unknown as {
  __geRateLimitStore?: Map<string, RateLimitBucket>;
};

const rateLimitStore =
  globalForRateLimit.__geRateLimitStore ?? new Map<string, RateLimitBucket>();

if (!globalForRateLimit.__geRateLimitStore) {
  globalForRateLimit.__geRateLimitStore = rateLimitStore;
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "127.0.0.1";
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const existing = rateLimitStore.get(key);

  // Periodic lightweight cleanup to avoid unbounded memory growth
  if (rateLimitStore.size > 5000) {
    for (const [k, v] of rateLimitStore.entries()) {
      if (v.resetAt <= now) {
        rateLimitStore.delete(k);
      }
    }
  }

  if (!existing || existing.resetAt <= now) {
    rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }

  if (existing.count >= maxRequests) {
    const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return { allowed: false, retryAfterSec };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

export function clampString(raw: unknown, maxLength: number): string {
  if (typeof raw !== "string") return "";
  return raw.trim().slice(0, maxLength);
}

export function clampOptionalString(
  raw: unknown,
  maxLength: number
): string | null {
  const value = clampString(raw, maxLength);
  return value ? value : null;
}

export function validateHttpsUrl(
  raw: unknown,
  maxLength = 500
): { valid: boolean; value: string | null } {
  if (raw === null || raw === "") {
    return { valid: true, value: null };
  }
  if (typeof raw !== "string") {
    return { valid: false, value: null };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, value: null };
  }
  if (trimmed.length > maxLength) {
    return { valid: false, value: null };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") {
      return { valid: false, value: null };
    }
    if (parsed.username || parsed.password) {
      return { valid: false, value: null };
    }
    return { valid: true, value: parsed.toString() };
  } catch {
    return { valid: false, value: null };
  }
}

export async function recordAuditLog(params: {
  schoolId?: string | null;
  userId?: string | null;
  action: string;
  resource: string;
  resourceId?: string | null;
  details?: Record<string, unknown> | string | null;
  ipAddress?: string | null;
}) {
  try {
    const detailsStr =
      params.details == null
        ? null
        : typeof params.details === "string"
        ? params.details.slice(0, 1000)
        : JSON.stringify(params.details).slice(0, 1000);

    await prisma.auditLog.create({
      data: {
        schoolId: params.schoolId ?? null,
        userId: params.userId ?? null,
        action: params.action.slice(0, 80),
        resource: params.resource.slice(0, 80),
        resourceId: params.resourceId ? params.resourceId.slice(0, 120) : null,
        details: detailsStr,
        ipAddress: params.ipAddress ? params.ipAddress.slice(0, 64) : null,
      },
    });
  } catch (error) {
    console.error("Failed to write audit log:", error);
  }
}
