export type WhatsappProviderMode = "meta_cloud" | "evolution" | "simulation";

export interface WhatsappSendResult {
  ok: boolean;
  provider: WhatsappProviderMode;
  status: "entregue" | "falha";
  externalId?: string;
  error?: string;
}

function normalizeBrazilianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("55") && digits.length >= 12) return digits;
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits;
}

export function getActiveWhatsappProvider(): WhatsappProviderMode {
  const configured = (process.env.WHATSAPP_PROVIDER || "").trim().toLowerCase();
  if (
    configured === "meta_cloud" &&
    process.env.WHATSAPP_API_TOKEN &&
    process.env.WHATSAPP_PHONE_NUMBER_ID
  ) {
    return "meta_cloud";
  }
  if (
    configured === "evolution" &&
    process.env.WHATSAPP_API_URL &&
    process.env.WHATSAPP_API_TOKEN &&
    process.env.WHATSAPP_INSTANCE
  ) {
    return "evolution";
  }
  return "simulation";
}

export async function sendWhatsappMessage(params: {
  phone: string;
  message: string;
}): Promise<WhatsappSendResult> {
  const provider = getActiveWhatsappProvider();
  const to = normalizeBrazilianPhone(params.phone);

  if (!to || to.length < 10) {
    return {
      ok: false,
      provider,
      status: "falha",
      error: "Número de WhatsApp inválido.",
    };
  }

  if (provider === "simulation") {
    return {
      ok: true,
      provider: "simulation",
      status: "entregue",
      externalId: `sim_${Date.now()}`,
    };
  }

  try {
    if (provider === "meta_cloud") {
      const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID!;
      const token = process.env.WHATSAPP_API_TOKEN!;
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to,
            type: "text",
            text: { body: params.message },
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          ok: false,
          provider,
          status: "falha",
          error: data?.error?.message || `Meta API HTTP ${res.status}`,
        };
      }
      return {
        ok: true,
        provider,
        status: "entregue",
        externalId: data?.messages?.[0]?.id,
      };
    }

    // Evolution API
    const baseUrl = process.env.WHATSAPP_API_URL!.replace(/\/+$/, "");
    const instance = encodeURIComponent(process.env.WHATSAPP_INSTANCE!);
    const token = process.env.WHATSAPP_API_TOKEN!;
    const res = await fetch(`${baseUrl}/message/sendText/${instance}`, {
      method: "POST",
      headers: {
        apikey: token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        number: to,
        text: params.message,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        provider,
        status: "falha",
        error: data?.message || `Evolution API HTTP ${res.status}`,
      };
    }
    return {
      ok: true,
      provider,
      status: "entregue",
      externalId: data?.key?.id,
    };
  } catch (err) {
    return {
      ok: false,
      provider,
      status: "falha",
      error: err instanceof Error ? err.message : "Erro de rede ao enviar WhatsApp",
    };
  }
}
