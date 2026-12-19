"use strict";

/**
 * HTTP client for a running FoxProfile API (Camoufox / fingerprint-chromium engine).
 * Same contract as FoxLogin's client so FlowRunner routes work unchanged.
 */

class FoxProfileError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = "FoxProfileError";
    this.status = status;
  }
}

function normalizeBaseUrl(baseUrl) {
  const parsed = new URL(baseUrl || "http://127.0.0.1:8000");
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("FoxProfile URL phải dùng HTTP hoặc HTTPS");
  }
  return parsed.toString().replace(/\/$/, "");
}

class FoxProfileClient {
  constructor({ baseUrl = "http://127.0.0.1:8000", token = "", fetchImpl = fetch } = {}) {
    this.baseUrl = normalizeBaseUrl(baseUrl);
    this.token = token || "";
    this.fetchImpl = fetchImpl;
  }

  configure({ baseUrl, token } = {}) {
    if (baseUrl !== undefined) this.baseUrl = normalizeBaseUrl(baseUrl);
    if (token !== undefined) this.token = token || "";
  }

  async request(method, path, body, { signal, timeout = 135_000, raw = false, query, prefix = "/api/v1" } = {}) {
    const url = new URL(`${this.baseUrl}${prefix}${path}`);
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
      }
    }
    const headers = {
      ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" })
    };
    let response;
    try {
      response = await this.fetchImpl(url, {
        method,
        headers,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeout)]) : AbortSignal.timeout(timeout)
      });
    } catch (error) {
      if (signal?.aborted) throw new FoxProfileError("Đã dừng flow", 499);
      throw new FoxProfileError(`Không kết nối được FoxProfile (${this.baseUrl}): ${error.message}`, 503);
    }
    if (!response.ok) {
      let detail = `${response.status} ${response.statusText}`;
      try {
        const data = await response.json();
        detail = typeof data.detail === "string" ? data.detail : (data.message || JSON.stringify(data.detail || data));
      } catch {}
      throw new FoxProfileError(`FoxProfile: ${detail}`, response.status);
    }
    if (raw) return response;
    if (response.status === 204) return null;
    const type = response.headers.get("content-type") || "";
    if (type.includes("application/json")) return response.json();
    return response.text();
  }

  health(timeout = 3000) { return this.request("GET", "/health", undefined, { timeout }); }
  profiles() { return this.request("GET", "/profiles"); }
  getProfile(name) { return this.request("GET", `/profiles/${encodeURIComponent(name)}`); }
  createProfile(body) { return this.request("POST", "/profiles", body); }
  updateProfile(name, body) { return this.request("PATCH", `/profiles/${encodeURIComponent(name)}`, body); }
  deleteProfile(name) { return this.request("DELETE", `/profiles/${encodeURIComponent(name)}`); }
  status(name, signal) { return this.request("GET", `/browser/${encodeURIComponent(name)}/status`, undefined, { signal }); }
  launch(name, signal) { return this.request("POST", `/browser/${encodeURIComponent(name)}/launch`, undefined, { signal, timeout: 180_000 }); }
  stop(name, signal) { return this.request("POST", `/browser/${encodeURIComponent(name)}/stop`, undefined, { signal }); }
  fingerprint(name) { return this.request("GET", `/profiles/${encodeURIComponent(name)}/fingerprint`); }
  regenerateFingerprint(name) { return this.request("DELETE", `/profiles/${encodeURIComponent(name)}/fingerprint`); }
  ipCheck(name) { return this.request("GET", `/profiles/${encodeURIComponent(name)}/ip-check`, undefined, { timeout: 30_000 }); }
  exportCookies(name, format = "json") {
    return this.request("GET", `/profiles/${encodeURIComponent(name)}/cookies`, undefined, { query: { format } });
  }
  importCookies(name, content) {
    return this.request("POST", `/profiles/${encodeURIComponent(name)}/cookies`, { content });
  }
  page(name, method, route, body, signal) {
    return this.request(method, `/browser/${encodeURIComponent(name)}/page${route}`, body, { signal });
  }
  screenshot(name, signal) {
    return this.request("GET", `/browser/${encodeURIComponent(name)}/page/screenshot`, undefined, { signal, raw: true });
  }
}

module.exports = { FoxProfileClient, FoxProfileError };
