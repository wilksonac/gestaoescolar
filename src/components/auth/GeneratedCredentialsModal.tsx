"use client";

import React, { useState } from "react";
import { Check, Copy, KeyRound, ShieldCheck, X } from "lucide-react";

export interface GeneratedCredentialsPayload {
  title: string;
  recipientName: string;
  email: string;
  temporaryPassword?: string;
  alreadyExisted?: boolean;
  schoolName: string;
}

export function GeneratedCredentialsModal({
  credentials,
  onClose,
}: {
  credentials: GeneratedCredentialsPayload | null;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  if (!credentials) return null;

  const portalUrl =
    typeof window !== "undefined" ? `${window.location.origin}/login` : "/login";

  const whatsappMessage = credentials.temporaryPassword
    ? `Olá, ${credentials.recipientName}! Seu acesso ao portal da ${credentials.schoolName} foi criado:\n\n🔗 Link: ${portalUrl}\n📧 E-mail: ${credentials.email}\n🔑 Senha temporária: ${credentials.temporaryPassword}\n\nNo primeiro acesso, o sistema pedirá para você criar sua senha pessoal.`
    : `Olá, ${credentials.recipientName}! Seu acesso ao portal da ${credentials.schoolName} continua ativo com o e-mail ${credentials.email} em ${portalUrl}.`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(whatsappMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 bg-emerald-50 border-b border-emerald-200">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <KeyRound className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-emerald-950">
                {credentials.title}
              </h3>
              <p className="text-[11px] font-medium text-emerald-800">
                {credentials.recipientName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {credentials.alreadyExisted ? (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-700 leading-relaxed">
              Já existe uma conta cadastrada com o e-mail{" "}
              <strong className="text-slate-950">{credentials.email}</strong>. A
              senha atual foi mantida sem alterações.
            </div>
          ) : (
            <>
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
                <div>
                  <p className="text-[10px] font-bold uppercase text-slate-500">
                    E-mail de Login
                  </p>
                  <p className="text-sm font-bold text-slate-950 font-mono select-all">
                    {credentials.email}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase text-slate-500">
                    Senha Temporária (1º Acesso)
                  </p>
                  <p className="text-base font-extrabold text-indigo-700 font-mono select-all">
                    {credentials.temporaryPassword}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-[11px] font-medium text-amber-900">
                <ShieldCheck className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  Esta senha temporária é exibida apenas agora. No primeiro
                  login, o usuário será obrigado a definir uma nova senha
                  pessoal.
                </span>
              </div>
            </>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-bold text-white transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Copiado!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copiar para WhatsApp</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-slate-100 hover:bg-slate-200 px-4 py-2 text-xs font-bold text-slate-800 cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
