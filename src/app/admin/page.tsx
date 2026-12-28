"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight, GraduationCap, Lock, LogOut, ShieldCheck } from "lucide-react";
import { PlanConfigPanel } from "@/components/modules/PlanConfigPanel";
import { useRole } from "@/context/RoleContext";

export default function AdminOperatorPage() {
  const { user, authLoading, logout, toast } = useRole();

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#eef2f6] flex items-center justify-center text-sm font-semibold text-slate-600">
        Verificando credenciais do operador...
      </div>
    );
  }

  if (!user || user.role !== "admin") {
    return (
      <div className="min-h-screen bg-[#eef2f6] flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white border border-slate-200 shadow-lg p-7 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-700">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-extrabold text-slate-950">
            Acesso Restrito ao Operador Técnico
          </h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            Apenas contas com perfil <strong>admin</strong> podem gerenciar planos,
            domínios e configurações de escolas.
          </p>
          <div className="flex items-center justify-center gap-2 pt-2">
            <Link
              href="/"
              className="rounded-xl bg-slate-100 hover:bg-slate-200 px-4 py-2 text-xs font-bold text-slate-800 transition-colors"
            >
              Voltar ao Portal
            </Link>
            <button
              type="button"
              onClick={logout}
              className="rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-bold text-white transition-colors cursor-pointer"
            >
              Trocar de Conta
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#eef2f6] text-slate-900">
      {/* Dedicated Technical Operator Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-300/80 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold text-slate-950">
                Console Técnico do Operador
              </p>
              <p className="text-[11px] font-semibold text-slate-600">
                Gestão de escolas, planos e módulos • Sem acesso a dados dos alunos ou financeiro
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800 border border-emerald-200">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>LGPD: Dados da escola isolados</span>
            </span>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-800 transition-colors"
            >
              <span>Abrir Portal da Escola</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-3 py-2 text-xs font-bold transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
        <PlanConfigPanel />
      </main>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm rounded-2xl bg-slate-900 text-white px-4 py-3 shadow-xl border border-slate-700/80 text-xs">
          <p className="font-bold text-white">{toast.title}</p>
          {toast.description && (
            <p className="text-slate-300 mt-0.5 leading-relaxed">
              {toast.description}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
