import crypto from "crypto";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

const ALL_PERMISSIONS = [
  "dashboard",
  "alunos",
  "professores",
  "financeiro",
  "whatsapp",
  "comunicados",
  "calendario",
  "relatorios",
];

async function main() {
  const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "";
  const nome = (process.env.ADMIN_NAME || "Operador Técnico").trim();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error("Erro: defina a variável de ambiente ADMIN_EMAIL com um e-mail válido.");
    process.exit(1);
  }
  if (password.length < 8) {
    console.error("Erro: defina a variável de ambiente ADMIN_PASSWORD com pelo menos 8 caracteres.");
    process.exit(1);
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`Admin "${email}" já existe no banco. Nenhuma alteração feita.`);
    return;
  }

  await prisma.user.create({
    data: {
      email,
      nome,
      cargo: "Administrador da Plataforma",
      passwordHash: hashPassword(password),
      mustChangePassword: false,
      role: "admin",
      isSchoolAdmin: true,
      permissions: JSON.stringify(ALL_PERMISSIONS),
      schoolId: null,
      studentId: null,
      ativo: true,
    },
  });

  console.log(`Operador Técnico (admin) criado com sucesso: ${email}`);
}

main()
  .catch((err) => {
    console.error("Falha no bootstrap:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
