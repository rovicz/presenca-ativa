import { auth, configured } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { workspaceSchema } from "@/features/attendance/schema";

async function currentUser() {
  if (!configured()) return null;
  const { data } = await (await auth()).auth.getUser();
  return data.user;
}

export async function GET() {
  const user = await currentUser();
  if (!user) return Response.json({}, { status: 401 });

  const workspace = await prisma.workspace.findUnique({
    where: { userId: user.id },
  });
  return Response.json(workspace?.data ?? null);
}

export async function PUT(request: Request) {
  const user = await currentUser();
  if (!user) return Response.json({}, { status: 401 });

  const parsed = workspaceSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success)
    return Response.json({ error: "Dados inválidos" }, { status: 400 });

  await prisma.workspace.upsert({
    where: { userId: user.id },
    create: { userId: user.id, data: parsed.data },
    update: { data: parsed.data },
  });
  return Response.json({ ok: true });
}
