import { tick } from "@/lib/simulator";

/** Advances the demo simulation by one step. Disabled in production unless TOLO_DEMO=1. */
export async function POST(req: Request) {
  if (process.env.NODE_ENV === "production" && process.env.TOLO_DEMO !== "1") {
    return Response.json({ error: "not found" }, { status: 404 });
  }
  const spawn = Number(new URL(req.url).searchParams.get("spawn") ?? "0.08");
  return Response.json({ log: tick({ spawnChance: Number.isFinite(spawn) ? spawn : 0.08 }) });
}
