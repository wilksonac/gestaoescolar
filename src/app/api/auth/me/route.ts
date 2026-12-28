import { NextResponse } from "next/server";
import { ensureSeedUsers, getSessionFromRequest } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    await ensureSeedUsers();
    const user = await getSessionFromRequest(request);
    if (!user) {
      return NextResponse.json({ authenticated: false, user: null }, { status: 401 });
    }
    return NextResponse.json({ authenticated: true, user });
  } catch (error) {
    console.error("GET /api/auth/me error:", error);
    return NextResponse.json(
      { error: "Erro ao verificar sessão." },
      { status: 500 }
    );
  }
}
