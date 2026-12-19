"use strict";

const net = require("node:net");
const http = require("node:http");

const VALID_SCHEMES = new Set(["http", "https", "socks4", "socks5"]);

/**
 * Parse common proxy formats:
 * - [scheme://][user:pass@]host:port
 * - host:port:user:pass
 * - user:pass@host:port
 * - host:port
 */
function parseProxy(raw) {
  const input = String(raw || "").trim();
  if (!input) return null;

  let scheme = "http";
  let host = "";
  let port = 0;
  let username = "";
  let password = "";

  if (input.includes("://")) {
    let parsed;
    try {
      parsed = new URL(input);
    } catch {
      throw new Error(`Proxy không hợp lệ: ${input}`);
    }
    scheme = parsed.protocol.replace(/:$/, "").toLowerCase();
    if (!VALID_SCHEMES.has(scheme)) {
      throw new Error(`Giao thức proxy không hỗ trợ: ${scheme}`);
    }
    host = parsed.hostname;
    port = Number(parsed.port);
    username = decodeURIComponent(parsed.username || "");
    password = decodeURIComponent(parsed.password || "");
  } else if (input.includes("@")) {
    const at = input.lastIndexOf("@");
    const creds = input.slice(0, at);
    const hostPort = input.slice(at + 1);
    const colonCred = creds.indexOf(":");
    if (colonCred >= 0) {
      username = creds.slice(0, colonCred);
      password = creds.slice(colonCred + 1);
    } else {
      username = creds;
    }
    const hp = splitHostPort(hostPort);
    host = hp.host;
    port = hp.port;
  } else {
    const parts = input.split(":");
    if (parts.length === 2) {
      host = parts[0].trim();
      port = Number(parts[1]);
    } else if (parts.length === 4) {
      host = parts[0].trim();
      port = Number(parts[1]);
      username = parts[2];
      password = parts[3];
    } else if (parts.length > 4 && !input.startsWith("[")) {
      // host:port:user:pass_with_colon
      host = parts[0].trim();
      port = Number(parts[1]);
      username = parts[2];
      password = parts.slice(3).join(":");
    } else {
      const hp = splitHostPort(input);
      host = hp.host;
      port = hp.port;
    }
  }

  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Proxy không hợp lệ (host/port): ${input}`);
  }

  const hostFmt = host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
  const auth = username
    ? `${encodeURIComponent(username)}:${encodeURIComponent(password)}@`
    : "";
  const maskedAuth = username ? `${username}:***@` : "";

  return {
    raw: input,
    scheme,
    host,
    port,
    username,
    password,
    hasAuth: Boolean(username || password),
    server: `${scheme}://${hostFmt}:${port}`,
    url: `${scheme}://${auth}${hostFmt}:${port}`,
    masked: `${scheme}://${maskedAuth}${hostFmt}:${port}`
  };
}

function splitHostPort(text) {
  const s = String(text || "").trim();
  if (s.startsWith("[")) {
    const end = s.indexOf("]");
    if (end < 0) throw new Error(`Proxy IPv6 không hợp lệ: ${s}`);
    const host = s.slice(1, end);
    const portStr = s.slice(end + 1).replace(/^:/, "");
    return { host, port: Number(portStr) };
  }
  const idx = s.lastIndexOf(":");
  if (idx < 0) throw new Error(`Thiếu port trong proxy: ${s}`);
  return { host: s.slice(0, idx).trim(), port: Number(s.slice(idx + 1)) };
}

function maskProxy(raw) {
  if (!raw || !String(raw).trim()) return "";
  try {
    return parseProxy(raw).masked;
  } catch {
    return String(raw).replace(/:\/\/([^:@]+):([^@]+)@/, "://$1:***@");
  }
}

function tcpConnect(host, port, timeoutMs = 10_000) {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host, port });
    let settled = false;
    const done = (err) => {
      if (settled) return;
      settled = true;
      socket.setTimeout(0);
      if (err) {
        socket.destroy();
        reject(err);
      } else {
        resolve(socket);
      }
    };
    socket.setTimeout(timeoutMs, () => done(new Error(`Timeout kết nối ${host}:${port}`)));
    socket.once("connect", () => done(null));
    socket.once("error", done);
  });
}

function readExact(socket, length, timeoutMs = 10_000) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let timer = null;
    const cleanup = () => {
      if (timer) clearTimeout(timer);
      socket.off("data", onData);
      socket.off("error", onError);
      socket.off("close", onClose);
    };
    const onData = (chunk) => {
      chunks.push(chunk);
      total += chunk.length;
      if (total >= length) {
        cleanup();
        const combined = Buffer.concat(chunks);
        const head = combined.subarray(0, length);
        const rest = combined.subarray(length);
        if (rest.length) socket.unshift(rest);
        resolve(head);
      }
    };
    const onError = (err) => { cleanup(); reject(err); };
    const onClose = () => { cleanup(); reject(new Error("Kết nối SOCKS bị đóng sớm")); };
    timer = setTimeout(() => { cleanup(); reject(new Error("Timeout đọc dữ liệu SOCKS")); }, timeoutMs);
    socket.on("data", onData);
    socket.once("error", onError);
    socket.once("close", onClose);
  });
}

/**
 * Establish a SOCKS5 tunnel to targetHost:targetPort.
 * Returns the connected net.Socket ready for raw I/O.
 */
async function connectViaSocks5(proxy, targetHost, targetPort, timeoutMs = 12_000) {
  const socket = await tcpConnect(proxy.host, proxy.port, timeoutMs);
  try {
    const methods = proxy.hasAuth ? [0x00, 0x02] : [0x00];
    socket.write(Buffer.from([0x05, methods.length, ...methods]));
    const greet = await readExact(socket, 2, timeoutMs);
    if (greet[0] !== 0x05) throw new Error("Server không phản hồi SOCKS5 hợp lệ");
    if (greet[1] === 0xff) throw new Error("SOCKS5 từ chối phương thức xác thực");

    if (greet[1] === 0x02) {
      const userBuf = Buffer.from(proxy.username || "", "utf8");
      const passBuf = Buffer.from(proxy.password || "", "utf8");
      const authPacket = Buffer.concat([
        Buffer.from([0x01, userBuf.length]),
        userBuf,
        Buffer.from([passBuf.length]),
        passBuf
      ]);
      socket.write(authPacket);
      const authRes = await readExact(socket, 2, timeoutMs);
      if (authRes[1] !== 0x00) throw new Error("Sai username/password SOCKS5");
    }

    const hostBuf = Buffer.from(targetHost, "utf8");
    const portBuf = Buffer.alloc(2);
    portBuf.writeUInt16BE(targetPort, 0);
    const reqPacket = Buffer.concat([
      Buffer.from([0x05, 0x01, 0x00, 0x03, hostBuf.length]),
      hostBuf,
      portBuf
    ]);
    socket.write(reqPacket);
    const replyHead = await readExact(socket, 4, timeoutMs);
    if (replyHead[0] !== 0x05 || replyHead[1] !== 0x00) {
      throw new Error(`SOCKS5 CONNECT thất bại (code=${replyHead[1]})`);
    }
    const atyp = replyHead[3];
    if (atyp === 0x01) await readExact(socket, 4 + 2, timeoutMs);
    else if (atyp === 0x04) await readExact(socket, 16 + 2, timeoutMs);
    else if (atyp === 0x03) {
      const lenBuf = await readExact(socket, 1, timeoutMs);
      await readExact(socket, lenBuf[0] + 2, timeoutMs);
    }
    return socket;
  } catch (err) {
    socket.destroy();
    throw err;
  }
}

function httpGetOverSocket(socket, host, pathStr, timeoutMs = 10_000) {
  return new Promise((resolve, reject) => {
    let raw = "";
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error("Timeout đọc phản hồi HTTP qua proxy"));
    }, timeoutMs);
    socket.on("data", (chunk) => { raw += chunk.toString("utf8"); });
    socket.once("error", (err) => { clearTimeout(timer); reject(err); });
    socket.once("end", () => {
      clearTimeout(timer);
      const sep = raw.indexOf("\r\n\r\n");
      const body = sep >= 0 ? raw.slice(sep + 4) : raw;
      resolve(body);
    });
    socket.write(
      `GET ${pathStr} HTTP/1.1\r\nHost: ${host}\r\nConnection: close\r\nAccept: application/json\r\nUser-Agent: AutoFlow/2.0\r\n\r\n`
    );
  });
}

function httpGetViaHttpProxy(proxy, targetUrl, timeoutMs = 12_000) {
  return new Promise((resolve, reject) => {
    const headers = {
      Host: new URL(targetUrl).host,
      Accept: "application/json",
      "User-Agent": "AutoFlow/2.0"
    };
    if (proxy.hasAuth) {
      const token = Buffer.from(`${proxy.username}:${proxy.password}`).toString("base64");
      headers["Proxy-Authorization"] = `Basic ${token}`;
    }
    const req = http.request({
      host: proxy.host,
      port: proxy.port,
      method: "GET",
      path: targetUrl,
      headers,
      timeout: timeoutMs
    }, (res) => {
      let data = "";
      res.on("data", (c) => { data += c; });
      res.on("end", () => {
        if (res.statusCode === 407) {
          return reject(new Error("Proxy yêu cầu xác thực (407 Proxy Authentication Required)"));
        }
        resolve({ status: res.statusCode, body: data });
      });
    });
    req.on("timeout", () => {
      req.destroy(new Error("Proxy request timeout"));
    });
    req.on("error", reject);
    req.end();
  });
}

async function fetchGeoThroughProxy(proxy, timeoutMs = 12_000) {
  const geoUrl = "http://ip-api.com/json/?fields=status,message,country,countryCode,regionName,city,timezone,isp,org,query";
  if (!proxy) {
    const res = await fetch(geoUrl, { signal: AbortSignal.timeout(timeoutMs) });
    const data = await res.json();
    return normalizeGeoPayload(data);
  }
  if (proxy.scheme === "socks5") {
    const socket = await connectViaSocks5(proxy, "ip-api.com", 80, timeoutMs);
    try {
      const body = await httpGetOverSocket(
        socket,
        "ip-api.com",
        "/json/?fields=status,message,country,countryCode,regionName,city,timezone,isp,org,query",
        timeoutMs
      );
      return normalizeGeoPayload(JSON.parse(body));
    } finally {
      socket.destroy();
    }
  }
  if (proxy.scheme === "http" || proxy.scheme === "https") {
    const res = await httpGetViaHttpProxy(proxy, geoUrl, timeoutMs);
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`Proxy trả về HTTP ${res.status}`);
    }
    return normalizeGeoPayload(JSON.parse(res.body));
  }
  // socks4: TCP check only
  const sock = await tcpConnect(proxy.host, proxy.port, timeoutMs);
  sock.destroy();
  return { ip: null, country: null, country_code: null, city: null, timezone: null, isp: null };
}

function normalizeGeoPayload(data) {
  if (!data || data.status === "fail") {
    throw new Error(data?.message || "Không lấy được thông tin GeoIP");
  }
  return {
    ip: data.query || data.ip || null,
    country: data.country || null,
    country_code: data.countryCode || null,
    region: data.regionName || null,
    city: data.city || null,
    timezone: data.timezone || null,
    isp: data.isp || null,
    org: data.org || null
  };
}

async function checkProxy(raw, { timeout = 12_000 } = {}) {
  const proxy = parseProxy(raw);
  if (!proxy) throw new Error("Giá trị proxy trống");
  const start = Date.now();
  try {
    const geo = await fetchGeoThroughProxy(proxy, timeout);
    const latency = Date.now() - start;
    return {
      ok: true,
      alive: true,
      proxy: proxy.masked,
      scheme: proxy.scheme,
      latency_ms: latency,
      ip: geo.ip,
      country: geo.country,
      country_code: geo.country_code,
      city: geo.city,
      timezone: geo.timezone,
      isp: geo.isp
    };
  } catch (err) {
    return {
      ok: false,
      alive: false,
      proxy: proxy.masked,
      scheme: proxy.scheme,
      latency_ms: Date.now() - start,
      error: err.message
    };
  }
}

async function geoCheck(raw, { timeout = 12_000 } = {}) {
  const proxy = raw ? parseProxy(raw) : null;
  const start = Date.now();
  const geo = await fetchGeoThroughProxy(proxy, timeout);
  return {
    ok: true,
    ...geo,
    latency_ms: Date.now() - start
  };
}

module.exports = {
  parseProxy,
  maskProxy,
  checkProxy,
  geoCheck,
  connectViaSocks5,
  tcpConnect
};
