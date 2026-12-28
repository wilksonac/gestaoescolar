"use client";

import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { AcademicModule } from "@/components/modules/AcademicModule";
import { AnnouncementsModule } from "@/components/modules/AnnouncementsModule";
import { CalendarModule } from "@/components/modules/CalendarModule";
import { DirectionDashboard } from "@/components/modules/DirectionDashboard";
import { FinanceModule } from "@/components/modules/FinanceModule";
import { GuardianPortalModule } from "@/components/modules/GuardianPortalModule";
import { ModulePlaceholder } from "@/components/modules/ModulePlaceholder";
import { OccurrencesModule } from "@/components/modules/OccurrencesModule";
import { ProfessorModule } from "@/components/modules/ProfessorModule";
import { ReportsModule } from "@/components/modules/ReportsModule";
import { TeachersModule } from "@/components/modules/TeachersModule";
import { UsersModule } from "@/components/modules/UsersModule";
import { WhatsappModule } from "@/components/modules/WhatsappModule";
import { useRole } from "@/context/RoleContext";
import { ModuleId, UserRole } from "@/types/school";

function getViewKey(role: UserRole, moduleId: ModuleId): string {
  if (moduleId === "calendario") return "calendario";
  if (role === "direcao") return `direcao:${moduleId}`;
  if (role === "professor") {
    if (moduleId === "ocorrencias") return "professor:ocorrencias";
    if (
      moduleId === "dashboard" ||
      moduleId === "chamada" ||
      moduleId === "notas"
    ) {
      return "professor:main";
    }
  }
  if (role === "responsavel") {
    if (
      moduleId === "dashboard" ||
      moduleId === "boletim" ||
      moduleId === "financeiro" ||
      moduleId === "comunicados" ||
      moduleId === "autorizacoes"
    ) {
      return "responsavel:main";
    }
  }
  return "placeholder";
}

function renderViewByKey(key: string) {
  switch (key) {
    case "calendario":
      return <CalendarModule />;
    case "direcao:dashboard":
      return <DirectionDashboard />;
    case "direcao:financeiro":
      return <FinanceModule />;
    case "direcao:whatsapp":
      return <WhatsappModule />;
    case "direcao:alunos":
      return <AcademicModule />;
    case "direcao:professores":
      return <TeachersModule />;
    case "direcao:comunicados":
      return <AnnouncementsModule />;
    case "direcao:relatorios":
      return <ReportsModule />;
    case "direcao:usuarios":
      return <UsersModule />;
    case "professor:ocorrencias":
      return <OccurrencesModule />;
    case "professor:main":
      return <ProfessorModule />;
    case "responsavel:main":
      return <GuardianPortalModule />;
    default:
      return <ModulePlaceholder />;
  }
}

export default function HomePage() {
  const { role, activeModule, activeSchool } = useRole();
  const scopeKey = `${activeSchool.id}:${role}`;
  const currentViewKey = getViewKey(role, activeModule);

  return (
    <AppShell>
      <div key={`${scopeKey}:${currentViewKey}`}>
        {renderViewByKey(currentViewKey)}
      </div>
    </AppShell>
  );
}
