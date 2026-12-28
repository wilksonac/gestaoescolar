"use client";

import React from "react";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { ROLES } from "@/data/mockSchool";
import { useRole } from "@/context/RoleContext";

export function ModulePlaceholder() {
  const { role, setActiveModule } = useRole();
  const roleMeta = ROLES[role];

  return (
    <div className="max-w-xl mx-auto py-12">
      <div className="rounded-3xl bg-white border border-slate-300/80 p-8 shadow-sm text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-700 border border-amber-200">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
            Acesso Restrito • Perfil {roleMeta.shortLabel}
          </p>
          <h1 className="text-xl font-extrabold text-slate-950">
            Módulo indisponível para o seu perfil
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Este módulo não está habilitado no plano atual da escola ou não faz
            parte das permissões do seu acesso. Caso precise de liberação, fale
            com a Direção Geral da escola.
          </p>
        </div>

        <div className="pt-2">
          <button
            type="button"
            onClick={() => setActiveModule("dashboard")}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Voltar ao Meu Painel</span>
          </button>
        </div>
      </div>
    </div>
  );
}
