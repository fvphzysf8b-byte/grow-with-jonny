import { createClient } from "npm:@supabase/supabase-js@2.121.0";
import { McpServer } from "npm:@modelcontextprotocol/sdk@1.32.3/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "npm:@modelcontextprotocol/sdk@1.32.3/server/webStandardStreamableHttp.js";
import { z } from "npm:zod@4.6.7";
import { createHandler, registerTools } from "./reader.mjs";

const project = Deno.env.get("SUPABASE_URL")!.replace(/\/$/, "");
const issuer = project + "/auth/v1";
const clientId = Deno.env.get("GWJ_OAUTH_CLIENT_ID");
const publicKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const endpoint = Deno.env.get("GWJ_MCP_URL") ?? project + "/functions/v1/gwj-reader";
const browserOrigin = "https://fvphzysf8b-byte.github.io";

Deno.serve(createHandler({
  endpoint, issuer, clientId, browserOrigin,
  async authenticate(token: string) {
    const db = createClient(project, publicKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { Authorization: "Bearer " + token } },
    });
    const { data, error } = await db.auth.getClaims(token);
    return error || !data ? null : { claims: data.claims, db };
  },
  async respond(req: Request, db: unknown, userId: string) {
    const server = new McpServer({ name: "grow-with-jonny", version: "1.0.0" });
    registerTools(server, z, db, userId);
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    try {
      await server.connect(transport);
      return await transport.handleRequest(req);
    } finally {
      await server.close();
    }
  },
}));
