import type { Metadata, Viewport } from "next";
import "./globals.css";
import { RoleProvider } from "@/context/RoleContext";

export const metadata: Metadata = {
  title: "Gerenciador Escolar — Gestão Acadêmica e Financeira",
  description:
    "Plataforma modular de gestão escolar: Direção, Professor e Portal da Família em um só sistema.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className="overflow-x-hidden">
      <body className="antialiased overflow-x-hidden max-w-full">
        <RoleProvider>{children}</RoleProvider>
      </body>
    </html>
  );
}
