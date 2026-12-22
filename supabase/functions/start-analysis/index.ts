// Startet die KI-Auswertung einer Anfrage aus der App. Die Auswertung selbst läuft über das Claude-Abo des Nutzers,
// ohne Claude-API-Schlüssel. Der Startschlüssel liegt nur hier als Secret und kann ausschließlich diesen einen Auftrag starten.
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const auth = req.headers.get("Authorization") ?? "";
  const { id } = await req.json().catch(() => ({}));
  if (typeof id !== "string" || !/^aiReport-[a-z0-9]{8,40}$/.test(id)) return json({ error: "bad_request" }, 400);

  // Mit den Rechten des angemeldeten Nutzers lesen: fremde oder erfundene Anfragen starten nichts
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: user } = await db.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
  if (!user?.user) return json({ error: "login" }, 401);
  const { data: row, error } = await db.from("items").select("data").eq("id", id).eq("type", "aiReport").eq("deleted", false).maybeSingle();
  if (error) return json({ error: "server" }, 500);
  if (row?.data?.status !== "waiting") return json({ error: "not_waiting" }, 409);

  const url = Deno.env.get("AUSWERTUNG_START_URL")?.trim();
  const token = Deno.env.get("AUSWERTUNG_START_TOKEN")?.trim();
  if (!url || !token) return json({ error: "setup" }, 503);
  if (!url.startsWith("https://api.anthropic.com/v1/claude_code/")) return json({ error: "setup" }, 503);
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "anthropic-version": "2026-10-21", "Content-Type": "application/json" },
    body: JSON.stringify({ text: id }),
  }).catch(() => null);
  if (res?.ok) return json({ ok: true });
  console.error("start-analysis", res?.status, await res?.text().catch(() => ""));
  if (res?.status === 429) return json({ error: "limit" }, 429);
  return json({ error: res && [400, 401, 403, 404].includes(res.status) ? "setup" : "unreachable" }, 502);
});
