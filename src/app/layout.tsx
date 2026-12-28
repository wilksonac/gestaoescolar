import type { Metadata } from "next";
import "./globals.css";
import { RoleProvider } from "@/context/RoleContext";

export const metadata: Metadata = {
  title: "Gerenciador Escolar — Gestão Acadêmica e Financeira",
  description:
    "Plataforma modular de gestão escolar: Direção, Professor e Portal da Família em um só sistema.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="antialiased">
        <RoleProvider>{children}</RoleProvider>
      </body>
    </html>
  );
}
