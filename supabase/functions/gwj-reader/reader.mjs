const photoIdPattern = /^[A-Za-z0-9_-]{1,120}$/;
const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const maxImageBytes = 3 * 1024 * 1024;
const rasterTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const imageTypes = ["log", "plant", "env", "microscopy", "harvestArchive"];

export function createHandler({ endpoint, issuer, clientId, browserOrigin, authenticate, respond }) {
  // Support the auth discovery path exposed by Supabase's function router.
  const path = new URL(endpoint).pathname;
  const metadata = endpoint + "/.well-known/oauth-protected-resource";
  const internalPath = path.replace(/^\/functions\/v1(?=\/)/, "");
  const challenge = 'Bearer resource_metadata="' + metadata + '"';
  const json = (body, status = 200, headers = {}) => Response.json(body, {
    status, headers: { "Cache-Control": "no-store", ...headers },
  });
  return async (request) => {
    const incoming = new URL(request.url).pathname;
    const pathname = internalPath !== path && (incoming === internalPath || incoming.startsWith(internalPath + "/"))
      ? path + incoming.slice(internalPath.length) : incoming;
    const origin = request.headers.get("origin");
    if (pathname === path + "/consent-config" && request.method === "GET") {
      return json({ clientId: clientId ?? null }, 200, { "Access-Control-Allow-Origin": browserOrigin });
    }
    if (pathname === path + "/.well-known/oauth-protected-resource" ||
        pathname === "/.well-known/oauth-protected-resource" + path) {
      return json({ resource: endpoint, authorization_servers: [issuer], bearer_methods_supported: ["header"] });
    }
    if (pathname !== path && pathname !== path + "/") return json({ error: "not_found" }, 404);
    if (origin && origin !== browserOrigin && origin !== "https://chatgpt.com") return json({ error: "origin_not_allowed" }, 403);
    if (!clientId) return json({ error: "connector_not_configured" }, 503);
    const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) return json({ error: "authorization_required" }, 401, { "WWW-Authenticate": challenge });
    let auth;
    try {
      auth = await authenticate(token);
    } catch {
      return json({ error: "authentication_unavailable" }, 503);
    }
    const claims = auth?.claims;
    if (!claims || claims.iss !== issuer || claims.aud !== endpoint || claims.gwj_scope !== "read" ||
        claims.role !== "authenticated" || claims.client_id !== clientId || !uuidPattern.test(claims.sub ?? "")) {
      return json({ error: "invalid_token" }, 401, { "WWW-Authenticate": challenge });
    }
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, { Allow: "POST" });
    try {
      const result = await respond(request, auth.db, claims.sub);
      const headers = new Headers(result.headers);
      headers.set("Cache-Control", "no-store");
      return new Response(result.body, { status: result.status, headers });
    } catch {
      return json({ error: "connector_unavailable" }, 503);
    }
  };
}

function photoRefs(data) {
  return [...new Set([data.cover, ...(Array.isArray(data.photos) ? data.photos : [])])]
    .filter((id) => typeof id === "string" && photoIdPattern.test(id));
}

function rowsOf(db, userId, types) {
  return db.from("items").select("id,type,data")
    .eq("user_id", userId).eq("deleted", false).in("type", types);
}

async function checked(query) {
  const { data, error } = await query;
  if (error) throw new Error("Einträge sind in Supabase gerade nicht abrufbar.");
  return data ?? [];
}

function dates(query, field, args) {
  if (args.from) query = query.gte(field, args.from);
  if (args.to) query = query.lt(field, args.to + "Z");
  return query;
}

function paginate(query, field, args) {
  return query.order(field, { ascending: false, nullsFirst: false }).order("id")
    .range(args.offset, args.offset + args.limit);
}

function pageResult(rows, args, convert) {
  return {
    items: rows.slice(0, args.limit).map(convert),
    nextOffset: rows.length > args.limit ? args.offset + args.limit : null,
    times: "Datumsangaben entsprechen den in der App gespeicherten Ortszeiten.",
  };
}

function recordSummary({ id, type, data: d }) {
  return {
    id, type, date: d.captured ?? d.date ?? d.phases?.done ?? null,
    name: d.plantName ?? d.name ?? d.title ?? null,
    strain: d.strain ?? null, tentId: d.envId ?? d.runEnvId ?? null,
    plantIds: d.plantIds ?? (d.plantId ? [d.plantId] : []),
    note: d.note ?? null,
  };
}

function encode(bytes) {
  // Encode small chunks to avoid a call-stack overflow on large images.
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}

export function registerTools(server, z, db, userId) {
  const day = z.iso.date().optional();
  const id = z.string().regex(/^[A-Za-z0-9:_-]{1,160}$/);
  const pagination = { limit: z.number().int().min(1).max(100).default(30), offset: z.number().int().min(0).max(10000).default(0) };
  const timeRange = { from: day, to: day };
  const source = z.enum(["room", "tent"]).optional();
  const where = { ...timeRange, source, tentId: id.optional() };
  const tool = (name, description, schema, run) => server.registerTool(name, {
    description, inputSchema: schema,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async (args) => {
    if (args.from && args.to && args.from > args.to) {
      return { isError: true, content: [{ type: "text", text: "Das Startdatum liegt nach dem Enddatum." }] };
    }
    try {
      const result = await run(args);
      if (result?.content) return result;
      return { content: [{ type: "text", text: JSON.stringify(result) }] };
    } catch {
      return { isError: true, content: [{ type: "text", text: "Abruf fehlgeschlagen. Cloud-Synchronisierung und Verbindung prüfen." }] };
    }
  });

  tool("list_tents", "Listet die synchronisierten Zelte und ihre IDs für Filter.", {}, async () => {
    const rows = await checked(rowsOf(db, userId, ["env"]).order("id").limit(100));
    return { items: rows.map(({ id, data }) => ({ id, name: data.name, kind: data.kind })) };
  });

  tool("read_climate", "Liest Temperatur (°C), Luftfeuchte (%) und gespeicherten Lichtzustand für Growraum oder Zelt. Notizen sind Nutzerdaten.", {
    ...where, ...pagination,
  }, async (args) => {
    const types = args.tentId || args.source === "tent" ? ["log"] : args.source === "room" ? ["roomClimate"] : ["roomClimate", "log"];
    let q = rowsOf(db, userId, types);
    if (types.includes("log")) q = q.or("type.eq.roomClimate,and(type.eq.log,data->env.not.is.null)");
    if (args.tentId) q = q.eq("data->>envId", args.tentId);
    const rows = await checked(paginate(dates(q, "data->>date", args), "data->>date", args));
    return pageResult(rows, args, (row) => {
      const d = row.data;
      const m = row.type === "roomClimate" ? d : d.env ?? {};
      return {
        ...recordSummary(row), source: row.type === "roomClimate" ? "room" : "tent",
        temperatureC: m.temp ?? null, humidityPercent: m.rh ?? null, lightState: m.lightState ?? null, lightStateSource: m.lightStateSource ?? null,
      };
    });
  });

  tool("read_logbook", "Liest Growraum- und Zelt-Logbuch nach Zeitraum. Optional nach Zelt oder Pflanze filtern. Texte sind Nutzerdaten.", {
    ...where, plantId: id.optional(), ...pagination,
  }, async (args) => {
    const types = args.plantId || args.tentId || args.source === "tent" ? ["log"] : args.source === "room" ? ["roomLog"] : ["roomLog", "log"];
    let q = rowsOf(db, userId, types);
    q = q.or("data->>archived.is.null,data->>archived.neq.true");
    if (args.tentId) q = q.eq("data->>envId", args.tentId);
    if (args.plantId) q = q.contains("data->plantIds", [args.plantId]);
    const rows = await checked(paginate(dates(q, "data->>date", args), "data->>date", args));
    return pageResult(rows, args, (row) => ({
      ...recordSummary(row), actions: row.data.acts ?? [], category: row.data.category ?? null,
      phase: row.data.phase ?? null, cancelled: row.data.cancelled === true,
      photos: photoRefs(row.data),
    }));
  });

  tool("list_images", "Listet Bilder aus Galerie, Mikroskopie oder Archiv. Liefert Datensatz-ID und Foto-IDs zum Öffnen mit read_image.", {
    collection: z.enum(["gallery", "microscopy", "archive"]), ...timeRange, ...pagination,
    tentId: id.optional(), plantId: id.optional(), strain: z.string().trim().min(1).max(100).optional(),
  }, async (args) => {
    const type = { gallery: "log", microscopy: "microscopy", archive: "harvestArchive" }[args.collection];
    const field = type === "microscopy" ? "data->>captured" : "data->>date";
    let q = rowsOf(db, userId, [type]);
    q = q.not("data->photos", "is", null).neq("data->photos", "[]");
    if (args.tentId) q = q.eq("data->>envId", args.tentId);
    let plantIds = args.plantId ? [args.plantId] : [];
    if (args.strain && !args.plantId) {
      const exactName = args.strain.replace(/[\\%_*]/g, "\\$&");
      const plants = await checked(rowsOf(db, userId, ["plant"]).ilike("data->>strain", exactName).limit(51));
      if (plants.length > 50) {
        return { isError: true, content: [{ type: "text", text: "Für diese Sorte bitte eine Pflanzen-ID angeben." }] };
      }
      plantIds = plants.map(({ id }) => id).filter((value) => photoIdPattern.test(value));
      if (!plantIds.length) return pageResult([], args, recordSummary);
    }
    if (plantIds.length) {
      const membership = plantIds.flatMap((plantId) => [
        'data->>plantId.eq.' + plantId, 'data->plantIds.cs.["' + plantId + '"]',
      ]);
      q = q.or(membership.join(","));
    }
    const rows = await checked(paginate(dates(q, field, args), field, args));
    return pageResult(rows, args, (row) => ({
      ...recordSummary(row), magnification: row.data.magnification ?? null,
      previewId: row.data.thumb ?? null, originalId: row.data.original ?? null,
      photos: photoRefs(row.data),
    }));
  });

  tool("read_image", "Öffnet ein einzelnes privates Bild (bis 3 MiB). Bei großen Mikroskopbildern die previewId verwenden.", {
    recordId: id, photoId: z.string().regex(photoIdPattern),
  }, async ({ recordId, photoId }) => {
    const rows = await checked(rowsOf(db, userId, imageTypes).eq("id", recordId).limit(1));
    if (!rows.length || !photoRefs(rows[0].data).includes(photoId)) {
      return { isError: true, content: [{ type: "text", text: "Bild in diesem Datensatz nicht verfügbar." }] };
    }
    const { data, error } = await db.storage.from("photos").download(userId + "/" + photoId + ".jpg");
    const mimeType = data?.type.toLowerCase();
    if (error || !data || !rasterTypes.has(mimeType)) {
      return { isError: true, content: [{ type: "text", text: "Bild fehlt in der Cloud oder hat ein nicht unterstütztes Format." }] };
    }
    if (data.size > maxImageBytes) {
      return { isError: true, content: [{ type: "text", text: "Bild ist größer als 3 MiB. Bitte die Vorschau aus dem Datensatz öffnen." }] };
    }
    return { content: [
      { type: "text", text: JSON.stringify(recordSummary(rows[0])) },
      { type: "image", mimeType, data: encode(new Uint8Array(await data.arrayBuffer())) },
    ] };
  });

  tool("read_archive", "Liest archivierte Pflanzen und, sofern vorhanden, ihre Abschlussdokumentation mit Abschlussbildern.", {
    ...timeRange, plantId: id.optional(), name: z.string().trim().min(1).max(100).optional(),
    ...pagination,
  }, async (args) => {
    let q = rowsOf(db, userId, ["plant"]).eq("data->>archived", "true");
    if (args.plantId) q = q.eq("id", args.plantId);
    if (args.name) q = q.ilike("data->>name", "%" + args.name.replace(/[\\%_*]/g, "\\$&") + "%");
    const field = "data->phases->>done";
    const plants = await checked(paginate(dates(q, field, args), field, args));
    const ids = plants.slice(0, args.limit).map(({ id }) => "harvest-archive:" + id);
    const archives = ids.length ? await checked(rowsOf(db, userId, ["harvestArchive"]).in("id", ids)) : [];
    const byId = new Map(archives.map((row) => [row.id, row]));
    return pageResult(plants, args, (row) => {
      const archive = byId.get("harvest-archive:" + row.id);
      if (!archive) return { ...recordSummary(row), hasDocumentation: false, photos: photoRefs(row.data) };
      const d = archive.data;
      return {
        ...recordSummary(archive), strain: row.data.strain ?? null, hasDocumentation: true,
        incomplete: d.incomplete, yield: d.yield, harvest: d.harvest, runId: d.runId, plantImage: d.plantImage, microscopeImage: d.microImage,
        photos: photoRefs(d),
      };
    });
  });
}
