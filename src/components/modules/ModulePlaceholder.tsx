"use client";

import React from "react";
import { ArrowLeft, CheckCircle2, Layers, Sparkles } from "lucide-react";
import { NAV_BY_ROLE, ROLES } from "@/data/mockSchool";
import { useRole } from "@/context/RoleContext";
import { ModuleId } from "@/types/school";

const MODULE_HIGHLIGHTS: Partial<Record<ModuleId, string[]>> = {
  financeiro: [
    "Geração em lote de mensalidades com Pix Copia e Cola + boleto",
    "Painel de inadimplência em tempo real por turma e faixa de atraso",
    "Baixa automática e histórico de acordos sem sanção pedagógica (Lei 9.870/99)",
  ],
  whatsapp: [
    "Régua automática de cobrança: D-3 (preventivo), D0 (vencimento) e D+3 (lembrete)",
    "Envio via API oficial da Meta (categoria Utilidade — baixo custo por mensagem)",
    "Segunda via de Pix em 1 clique e avisos urgentes para as famílias",
  ],
  alunos: [
    "Ficha completa do aluno com responsáveis pedagógicos e financeiros separados",
    "Organização por turma, turno, capacidade e taxa de ocupação",
    "Importação rápida de planilha da escola e fluxo de rematrícula",
  ],
  professores: [
    "Alocação por disciplina e turmas atribuídas",
    "Acompanhamento de fechamento de notas e chamadas pendentes por bimestre",
    "Acesso restrito apenas às turmas do próprio docente",
  ],
  comunicados: [
    "Envio segmentado por turma, segmento ou escola inteira",
    "Confirmação de leitura em tempo real (substitui grupos bagunçados)",
    "Canal oficial com opção de espelhamento no WhatsApp",
  ],
  calendario: [
    "Datas de provas, reuniões de pais, passeios e feriados sincronizados",
    "Visão compartilhada entre Direção, Professores e Responsáveis",
    "Lembretes automáticos antes de eventos importantes",
  ],
  relatorios: [
    "Boletim escolar e histórico em PDF com a identidade visual da escola",
    "Declarações automáticas (matrícula, frequência, quitação anual)",
    "Exportação de dados completa para transparência e segurança (LGPD)",
  ],
  chamada: [
    "Lista de chamada rápida por aula com marcação em 1 toque",
    "Alerta automático de falta para o responsável no WhatsApp",
    "Cálculo automático de percentual de frequência por bimestre",
  ],
  notas: [
    "Lançamento ágil por avaliação (provas, trabalhos, recuperação)",
    "Cálculo automático de média bimestral e situação do aluno",
    "Fechamento guiado para acabar com o caos do fim de bimestre",
  ],
  ocorrencias: [
    "Registro de elogios, advertências pedagógicas e observações da turma",
    "Histórico organizado visível para a coordenação e família",
    "Recados rápidos sem misturar WhatsApp pessoal do professor",
  ],
  boletim: [
    "Notas por disciplina e bimestre sempre atualizadas",
    "Resumo de frequência e alertas de faltas",
    "Download do boletim oficial em PDF",
  ],
  autorizacoes: [
    "Autorização digital de passeios e atividades extras em 1 clique",
    "Registro de data, hora e responsável que assinou",
    "Elimina bilhetes de papel perdidos na mochila",
  ],
};

export function ModulePlaceholder() {
  const { role, setRole, activeModule, setActiveModule } = useRole();
  const roleMeta = ROLES[role];
  const navItem = NAV_BY_ROLE[role].find((item) => item.id === activeModule);
  const highlights = MODULE_HIGHLIGHTS[activeModule] ?? [
    "Interface limpa e personalizada com a identidade da escola",
    "Dados integrados entre Secretaria, Professores e Famílias",
    "Pronto para demonstração e validação com a escola piloto",
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 border border-indigo-100">
            <Layers className="h-3.5 w-3.5" />
            <span>Módulo planejado • Perfil {roleMeta.shortLabel}</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mt-2">
            {navItem?.label ?? "Módulo do Sistema"}
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            {navItem?.description ?? roleMeta.description}
          </p>
        </div>

        <button
          onClick={() => {
            setRole("direcao");
            setActiveModule("dashboard");
          }}
          className="inline-flex items-center gap-2 self-start rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 shadow-2xs transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Voltar ao Dashboard da Direção</span>
        </button>
      </div>

      {/* Preview Card */}
      <div className="rounded-2xl bg-white border border-slate-300/80 p-6 sm:p-8 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700 border border-amber-200 shrink-0">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-950">
              Pronto para ser construído no próximo passo
            </h2>
            <p className="text-sm text-slate-700 mt-1">
              Como estamos construindo o sistema em módulos, este espaço já está conectado à navegação do perfil{" "}
              <strong className="text-slate-950">{roleMeta.label}</strong>. Quando você pedir para avançar para este módulo, implementaremos a tela completa com interações reais.
            </p>
          </div>
        </div>

        <div className="mt-6 pt-6 border-t border-slate-200">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-3">
            O que este módulo vai entregar para a escola
          </p>
          <ul className="grid gap-3 sm:grid-cols-3">
            {highlights.map((text, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-4 border border-slate-200"
              >
                <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                <span className="text-xs font-medium text-slate-800 leading-relaxed">
                  {text}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
