import assert from "node:assert/strict";
import { PGlite } from "npm:@electric-sql/pglite@0.6.4";
import { McpServer } from "npm:@modelcontextprotocol/sdk@1.32.3/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "npm:@modelcontextprotocol/sdk@1.32.3/server/webStandardStreamableHttp.js";
import { z } from "npm:zod@4.6.7";
import { createHandler, registerTools } from "../supabase/functions/gwj-reader/reader.mjs";

const alice = "00000000-0000-4000-8000-000000000001";
const bob = "00000000-0000-4000-8000-000000000002";
const clientId = "00000000-0000-4000-8000-000000000003";
const endpoint = "https://example.test/functions/v1/gwj-reader";
const issuer = "https://example.test/auth/v1";

Deno.test("Postgres RLS keeps OAuth clients read-only and isolates accounts", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role supabase_auth_admin;
      create schema auth; create schema storage;
      create function auth.jwt() returns jsonb language sql stable as $$
        select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
      $$;
      create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
      grant usage on schema auth, storage to authenticated;
      create table public.items(user_id uuid, id text, type text, data jsonb, deleted boolean);
      create table storage.objects(bucket_id text, name text);
      create table storage.buckets(id text, public boolean);
      alter table public.items enable row level security;
      alter table storage.objects enable row level security;
      insert into storage.buckets values ('photos', false);
      create policy fixture_items on public.items for all to authenticated
        using (user_id = auth.uid()) with check (user_id = auth.uid());
      create policy fixture_photos on storage.objects for all to authenticated
        using (name like auth.uid()::text || '/%') with check (name like auth.uid()::text || '/%');
      grant select, insert, update, delete on public.items, storage.objects to authenticated;
      insert into public.items values
        ('${alice}', 'log-a', 'log', '{"photos":["photo-a"]}', false),
        ('${alice}', 'deleted-a', 'log', '{"photos":["deleted-photo"]}', true),
        ('${alice}', 'stock-a', 'stockProduct', '{}', false),
        ('${bob}', 'log-b', 'log', '{"photos":["photo-b"]}', false);
      insert into storage.objects values
        ('photos','${alice}/photo-a.jpg'), ('photos','${alice}/unreferenced.jpg'),
        ('photos','${alice}/deleted-photo.jpg'), ('photos','${bob}/photo-b.jpg');
    `);
    for (const migration of ["20261222000100_gwj_reader_policies.sql", "20261222000200_gwj_token_hook.sql"]) {
      await db.exec(await Deno.readTextFile(new URL("../supabase/migrations/" + migration, import.meta.url)));
    }
    await db.query("insert into gwj_private.mcp_client values ($1,$2)", [clientId, endpoint]);
    await db.exec("set role supabase_auth_admin");
    const result = await db.query<{ event: { claims: Record<string, string> } }>(
      "select public.gwj_access_token_hook($1::jsonb) as event",
      [JSON.stringify({ client_id: clientId, claims: { aud: "authenticated", sub: alice } })],
    );
    assert.equal(result.rows[0].event.claims.aud, endpoint);
    assert.equal(result.rows[0].event.claims.gwj_scope, "read");
    const same = { claims: { aud: "authenticated", sub: alice } };
    const unmodified = await db.query("select public.gwj_access_token_hook($1::jsonb) as event", [same]);
    assert.deepEqual(unmodified.rows[0], { event: same });
    await db.exec("reset role; set role authenticated");

    for (const [user, log, photo, missing] of [[alice, "log-a", "photo-a", bob], [bob, "log-b", "photo-b", alice]]) {
      await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: user, client_id: clientId })]);
      assert.deepEqual((await db.query("select id from items")).rows, [{ id: log }]);
      assert.deepEqual((await db.query("select name from storage.objects")).rows, [{ name: user + "/" + photo + ".jpg" }]);
      assert.equal((await db.query("select id from items where user_id = $1", [missing])).rows.length, 0);
      assert.equal((await db.query("update items set data = '{}' returning id")).rows.length, 0);
      assert.equal((await db.query("delete from storage.objects returning name")).rows.length, 0);
      await assert.rejects(db.query("insert into items values ($1, 'new', 'log', '{}', false)", [user]), /row-level security/);
      await assert.rejects(db.query("insert into storage.objects values ('photos',$1)", [user + "/new.jpg"]), /row-level security/);
    }

    await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: alice })]);
    assert.deepEqual((await db.query("select id from items order by id")).rows, [{ id: "deleted-a" }, { id: "log-a" }, { id: "stock-a" }]);
    assert.deepEqual((await db.query("update items set data = '{}' where id = 'log-a' returning id")).rows, [{ id: "log-a" }]);
  } finally {
    await db.close();
  }
});

Deno.test("MCP authenticates, lists tools, reads climate and returns one private photo", async () => {
  const items = [
    { owner: alice, id: "climate-a", type: "roomClimate", data: { date: "2026-12-22T11:00", temp: 23, rh: 51 } },
    { owner: bob, id: "climate-b", type: "roomClimate", data: { date: "2026-12-22T11:00", temp: 18, rh: 40 } },
    { owner: alice, id: "gallery-a", type: "log", data: { date: "2026-12-22T11:00", photos: ["photo-a"] } },
    { owner: bob, id: "gallery-b", type: "log", data: { date: "2026-12-22T11:00", photos: ["photo-b"] } },
    { owner: alice, id: "micro-a", type: "microscopy", data: { captured: "2026-12-22T11:00", photos: ["micro-a-img"], thumb: "micro-a-img" } },
    { owner: alice, id: "plant-a", type: "plant", data: { name: "Test", archived: true, phases: { done: "2026-12-22" } } },
    { owner: alice, id: "harvest-archive:plant-a", type: "harvestArchive", data: { plantId: "plant-a", photos: ["photo-a", "micro-a-img"] } },
  ];
  const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf2sAAAAASUVORK5CYII=";
  function fixture(user: string) {
    return {
      from() {
        let rows = items.filter((item) => item.owner === user);
        const q = {
          select: () => q,
          eq(key: string, value: string) {
            if (key === "user_id") rows = rows.filter((row) => row.owner === value);
            if (key === "id") rows = rows.filter((row) => row.id === value);
            return q;
          },
          in(key: "type" | "id", values: string[]) {
            rows = rows.filter((row) => values.includes(row[key]));
            return q;
          },
          not: () => q, neq: () => q, order: () => q,
          limit: (n: number) => ({ data: rows.slice(0, n) }),
          range: (start: number, end: number) => ({ data: rows.slice(start, end + 1) }),
        };
        return Object.assign(q, {
          then: (resolve: (result: { data: typeof rows }) => unknown) => resolve({ data: rows }),
        });
      },
      storage: { from: () => ({
        download: (path: string) => {
          assert.equal(path, user + "/photo-" + (user === alice ? "a" : "b") + ".jpg");
          return { data: new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], { type: "image/png" }) };
        },
      }) },
    };
  }
  const handler = createHandler({
    endpoint, issuer, clientId, browserOrigin: "https://example.github.io",
    authenticate: (token: string) => {
      const user = token === "bob" ? bob : alice;
      const claims = {
        iss: issuer, aud: token === "wrong-aud" ? "https://other.example" : endpoint,
        client_id: token === "app" ? null : clientId, sub: user,
        role: "authenticated", gwj_scope: "read",
      };
      return { db: fixture(user), claims };
    },
    async respond(req: Request, db: unknown, userId: string) {
      const server = new McpServer({ name: "test", version: "1.0.0" });
      registerTools(server, z, db, userId);
      const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true, sessionIdGenerator: undefined });
      try {
        await server.connect(transport);
        return await transport.handleRequest(req);
      } finally {
        await server.close();
      }
    },
  });
  const rpc = (method: string, params = {}, token?: string) => handler(new Request(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json", Accept: "application/json, text/event-stream",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  }));
  const anonymous = await rpc("tools/list");
  assert.equal(anonymous.status, 401);
  assert.match(anonymous.headers.get("WWW-Authenticate")!, /resource_metadata/);
  const metadata = await handler(new Request(endpoint + "/.well-known/oauth-protected-resource"));
  assert.equal((await metadata.json()).resource, endpoint);
  assert.equal((await rpc("tools/list", {}, "wrong-aud")).status, 401);
  assert.equal((await rpc("tools/list", {}, "app")).status, 401);
  const list = await (await rpc("tools/list", {}, "alice")).json();
  assert.equal(list.result.tools.length, 6);
  assert.ok(list.result.tools.every((t: { annotations: { readOnlyHint: boolean } }) => t.annotations.readOnlyHint));

  async function call(name: string, args: object, user = "alice") {
    const response = await rpc("tools/call", { name, arguments: args }, user);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    return (await response.json()).result;
  }
  const climate = await call("read_climate", { source: "room" });
  assert.equal(JSON.parse(climate.content[0].text).items[0].temperatureC, 23);
  const gallery = await call("list_images", { collection: "gallery" });
  assert.deepEqual(JSON.parse(gallery.content[0].text).items[0].photos, ["photo-a"]);
  const micro = await call("list_images", { collection: "microscopy" });
  assert.equal(JSON.parse(micro.content[0].text).items[0].previewId, "micro-a-img");
  const archive = await call("read_archive", {});
  assert.equal(JSON.parse(archive.content[0].text).items[0].hasDocumentation, true);
  const photo = await call("read_image", { recordId: "gallery-a", photoId: "photo-a" });
  assert.deepEqual(photo.content[1], { type: "image", data: png, mimeType: "image/png" });
  assert.equal((await call("read_image", { recordId: "gallery-a", photoId: "photo-b" })).isError, true);
  assert.equal((await call("read_image", { recordId: "gallery-a", photoId: "photo-a" }, "bob")).isError, true);
});
