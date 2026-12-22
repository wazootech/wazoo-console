import { endSession } from "@/lib/end-session";

/** POST signs out without requiring a working platform session. */
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return new Response(null, { status: 403 });
  await endSession();
  return Response.json({ ok: true });
}
