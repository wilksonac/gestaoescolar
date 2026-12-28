"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  Eye,
  EyeOff,
  GraduationCap,
  HelpCircle,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import { useRole } from "@/context/RoleContext";

const DEMO_ACCOUNTS = [
  {
    label: "Direção Geral — Superusuário (Horizonte)",
    email: "direcao@colegiohorizonte.com.br",
    password: "Direcao@2026",
    badge: "Superusuário",
    icon: Building2,
    color: "bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100",
  },
  {
    label: "Secretaria — Colaborador Direção (Limitado)",
    email: "secretaria@colegiohorizonte.com.br",
    password: "Secretaria@2026",
    badge: "Limitado",
    icon: Users,
    color: "bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100",
  },
  {
    label: "Professor (Colégio Horizonte)",
    email: "professor@colegiohorizonte.com.br",
    password: "Prof@2026",
    badge: "Professor",
    icon: UserCheck,
    color: "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100",
  },
  {
    label: "Responsável (Portal da Família)",
    email: "responsavel@colegiohorizonte.com.br",
    password: "Familia@2026",
    badge: "Família",
    icon: Users,
    color: "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100",
  },
  {
    label: "Operador Técnico (/admin)",
    email: "admin@gerenciadorescolar.com.br",
    password: "Admin@2026",
    badge: "Admin",
    icon: ShieldCheck,
    color: "bg-slate-100 text-slate-800 border-slate-300 hover:bg-slate-200",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const { refreshAuth } = useRole();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotHelp, setShowForgotHelp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Não foi possível entrar. Verifique suas credenciais.");
        return;
      }

      await refreshAuth();

      const params = new URLSearchParams(window.location.search);
      const next = params.get("next");
      const safeNext =
        next && next.startsWith("/") && !next.startsWith("//") ? next : null;

      if (data.user?.role === "admin") {
        router.replace(safeNext || "/admin");
      } else {
        router.replace(safeNext && !safeNext.startsWith("/admin") ? safeNext : "/");
      }
    } catch {
      setError("Erro de conexão ao tentar entrar.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#eef2f6] flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-5">
        <div className="rounded-3xl bg-white border border-slate-200/90 shadow-lg p-7 space-y-6">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-md">
              <GraduationCap className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-slate-950">
                Gerenciador Escolar
              </h1>
              <p className="text-xs font-medium text-slate-500">
                Acesso seguro com sessão autenticada e controle por perfil
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="email"
                className="block text-xs font-bold text-slate-700"
              >
                E-mail
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu.email@escola.com.br"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/60 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="password"
                  className="block text-xs font-bold text-slate-700"
                >
                  Senha
                </label>
                <button
                  type="button"
                  onClick={() => setShowForgotHelp((prev) => !prev)}
                  className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer"
                >
                  Esqueci minha senha
                </button>
              </div>
              <div className="relative">
                <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/60 pl-10 pr-10 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {showForgotHelp && (
              <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-3.5 py-3 text-xs text-indigo-950 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <HelpCircle className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                  <span>Como recuperar sua senha</span>
                </p>
                <p className="text-[11px] text-indigo-900 leading-relaxed">
                  <strong>Responsáveis e Professores:</strong> solicite uma nova
                  senha temporária diretamente na secretaria ou direção da sua
                  escola.
                </p>
                <p className="text-[11px] text-indigo-900 leading-relaxed">
                  <strong>Direção da escola:</strong> entre em contato com o
                  administrador da plataforma para redefinição segura.
                </p>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold text-sm py-2.5 px-4 shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <KeyRound className="h-4 w-4" />
              <span>{submitting ? "Entrando..." : "Entrar no Sistema"}</span>
            </button>
          </form>

          {process.env.NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS === "true" && (
            <div className="pt-4 border-t border-slate-200 space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Contas de Teste (Ambiente Local)
              </p>
              <div className="grid grid-cols-1 gap-2">
                {DEMO_ACCOUNTS.map((acc) => {
                  const Icon = acc.icon;
                  return (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => {
                        setEmail(acc.email);
                        setPassword(acc.password);
                        setError(null);
                      }}
                      className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors cursor-pointer ${acc.color}`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{acc.label}</span>
                      </span>
                      <span className="text-[10px] font-bold opacity-80 shrink-0">
                        Preencher
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <p className="text-center text-[11px] text-slate-500">
          Acesso seguro e protegido • Ambiente exclusivo da sua escola
        </p>
      </div>
    </div>
  );
}
