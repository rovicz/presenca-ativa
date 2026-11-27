import { z } from "zod";
import { auth, configured } from "@/lib/auth";

const credentials = {
  email: z.string().email(),
  password: z.string().min(1),
};
const requestSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("login"), ...credentials }),
  z.object({ mode: z.literal("register"), ...credentials }),
  z.object({ mode: z.literal("logout") }),
]);

export async function POST(request: Request) {
  if (!configured()) {
    return Response.json(
      { error: "Modo local. Configure o Supabase para utilizar uma conta." },
      { status: 503 },
    );
  }

  const parsed = requestSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success)
    return Response.json(
      { error: "Dados de acesso inválidos." },
      { status: 400 },
    );

  const { mode } = parsed.data;
  const { auth: account } = await auth();
  const result =
    mode === "logout"
      ? await account.signOut()
      : mode === "register"
        ? await account.signUp(parsed.data)
        : await account.signInWithPassword(parsed.data);

  return Response.json(
    { error: result.error?.message ?? null },
    { status: result.error ? 400 : 200 },
  );
}
