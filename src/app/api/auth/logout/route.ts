import { NextResponse } from "next/server";
import {
  clearSessionCookie,
  deleteSessionByToken,
  getSessionFromRequest,
  parseCookieHeader,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { getClientIp, recordAuditLog } from "@/lib/security";

export async function POST(request: Request) {
  try {
    const user = await getSessionFromRequest(request);
    const rawToken = parseCookieHeader(
      request.headers.get("cookie"),
      SESSION_COOKIE_NAME
    );

    if (rawToken) {
      await deleteSessionByToken(rawToken);
    }

    if (user) {
      await recordAuditLog({
        schoolId: user.schoolId,
        userId: user.id,
        action: "auth.logout",
        resource: "session",
        ipAddress: getClientIp(request),
      });
    }

    const response = NextResponse.json({ ok: true });
    clearSessionCookie(response);
    return response;
  } catch (error) {
    console.error("POST /api/auth/logout error:", error);
    const response = NextResponse.json({ ok: true });
    clearSessionCookie(response);
    return response;
  }
}
