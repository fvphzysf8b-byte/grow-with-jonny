import { project, publicKey } from "./project.js";

const el = (id) => document.getElementById(id);
const form = el("login");
const status = el("status");
const authorizationId = new URL(location.href).searchParams.get("authorization_id");
const configUrl = project + "/functions/v1/gwj-reader/consent-config";
let token, clientId, acceptableCallback;

function callback(value) {
  const url = new URL(value);
  if (url.origin !== "https://chatgpt.com" || url.username || url.password || url.hash ||
      !/^\/(connector_platform_oauth_redirect|connector\/oauth\/[A-Za-z0-9_-]+)$/.test(url.pathname)) {
    throw new Error("Die Rücksprungadresse gehört nicht zur ChatGPT-Verbindung.");
  }
  return url;
}

function returnToChatGPT(value) {
  const url = callback(value);
  if (acceptableCallback && url.origin + url.pathname !== acceptableCallback) {
    throw new Error("Die Rücksprungadresse der Anfrage hat sich geändert.");
  }
  token = null;
  location.replace(url.href);
}

async function auth(path, options = {}) {
  const headers = { apikey: publicKey };
  if (token) headers.Authorization = "Bearer " + token;
  if (options.body) headers["Content-Type"] = "application/json";
  const response = await fetch(project + "/auth/v1" + path, {
    method: options.method ?? "GET", headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
  });
  if (!response.ok) throw new Error(options.error ?? "Die Verbindung konnte nicht geändert werden.");
  return response.status === 204 || options.method === "DELETE" ? null : response.json();
}

function act(button, run) {
  return async () => {
    if (button.disabled) return;
    button.disabled = true;
    status.textContent = "";
    try {
      await run();
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : "Die Anfrage ist fehlgeschlagen.";
    } finally {
      button.disabled = false;
    }
  };
}

const authorizePath = authorizationId && /^[A-Za-z0-9_-]{1,128}$/.test(authorizationId)
  ? "/oauth/authorizations/" + authorizationId : null;

form.addEventListener("submit", (event) => {
  event.preventDefault();
  void act(form.querySelector("button"), async () => {
    if (authorizationId && !authorizePath) throw new Error("Die Anmeldeanfrage ist ungültig.");
    const config = await fetch(configUrl, { cache: "no-store" });
    if (!config.ok) throw new Error("Die ChatGPT-Verbindung ist noch nicht eingerichtet.");
    ({ clientId } = await config.json());
    if (!clientId) throw new Error("Die ChatGPT-Verbindung ist noch nicht eingerichtet.");
    const email = form.elements.email.value.trim();
    const password = form.elements.password.value;
    form.elements.password.value = "";
    token = (await auth("/token?grant_type=password", {
      method: "POST", body: { email, password },
      error: "Anmeldung fehlgeschlagen. Prüfe E-Mail und Passwort.",
    })).access_token;
    if (!token) throw new Error("Die Anmeldung wurde nicht bestätigt.");
    if (!authorizePath) {
      form.hidden = true;
      el("manage").hidden = false;
      return;
    }
    const details = await auth(authorizePath, { error: "Die Anmeldeanfrage ist ungültig oder abgelaufen." });
    if (typeof details.redirect_url === "string") {
      returnToChatGPT(details.redirect_url);
      return;
    }
    if (details.client?.id !== clientId) throw new Error("Dieser Connector ist für Grow with Jonny nicht freigegeben.");
    const url = callback(details.redirect_uri);
    acceptableCallback = url.origin + url.pathname;
    form.hidden = true;
    el("decision").hidden = false;
  })();
});

for (const action of ["approve", "deny"]) {
  const button = el(action);
  button.onclick = act(button, async () => {
    el(action === "approve" ? "deny" : "approve").disabled = true;
    try {
      const result = await auth(authorizePath + "/consent", { method: "POST", body: { action } });
      returnToChatGPT(result.redirect_url);
    } finally {
      el(action === "approve" ? "deny" : "approve").disabled = false;
    }
  });
}

el("revoke").onclick = act(el("revoke"), async () => {
  await auth("/user/oauth/grants?client_id=" + encodeURIComponent(clientId), { method: "DELETE" });
  token = null;
  el("manage").hidden = true;
  status.textContent = "Die Freigabe wurde widerrufen. Bereits ausgestellte Zugriffstokens laufen mit ihrer Gültigkeitsdauer ab.";
});
