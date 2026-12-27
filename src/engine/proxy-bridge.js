"use strict";

const http = require("node:http");
const net = require("node:net");
const { parseProxy, connectViaSocks5 } = require("./proxy");

/**
 * Local loopback HTTP proxy bridge for Chrome.
 * Chrome's `--proxy-server=` does not handle inline auth (`user:pass@`) or
 * authenticated SOCKS5 proxies without showing browser auth dialogs.
 * This bridge runs on 127.0.0.1:<random> and transparently forwards both
 * HTTP requests and CONNECT tunnels to the upstream HTTP/HTTPS or SOCKS5 proxy.
 */
class ProxyBridge {
  constructor(proxyInput, { onUpstreamError = null } = {}) {
    this.proxy = typeof proxyInput === "string" ? parseProxy(proxyInput) : proxyInput;
    if (!this.proxy) throw new Error("ProxyBridge cần cấu hình proxy hợp lệ");
    this.onUpstreamError = typeof onUpstreamError === "function" ? onUpstreamError : null;
    this.server = null;
    this.port = 0;
    this.sockets = new Set();
    this.rotations = 0;
  }

  /**
   * Hot-swap upstream proxy without closing Chrome or restarting the local bridge port.
   */
  setUpstream(proxyInput) {
    const parsed = typeof proxyInput === "string" ? parseProxy(proxyInput) : proxyInput;
    if (!parsed) throw new Error("Proxy upstream mới không hợp lệ");
    this.proxy = parsed;
    this.rotations += 1;
    return this.proxy;
  }

  _notifyUpstreamError(err) {
    if (!this.onUpstreamError) return;
    try { this.onUpstreamError(err, this.proxy); } catch {}
  }

  _track(socket) {
    this.sockets.add(socket);
    socket.once("close", () => this.sockets.delete(socket));
    return socket;
  }

  _authHeader() {
    if (!this.proxy.hasAuth) return null;
    const token = Buffer.from(`${this.proxy.username}:${this.proxy.password}`).toString("base64");
    return `Basic ${token}`;
  }

  _handleHttpRequest(req, res) {
    const auth = this._authHeader();
    if (this.proxy.scheme === "socks5") {
      let targetUrl;
      try {
        targetUrl = new URL(req.url);
      } catch {
        res.writeHead(400);
        res.end("Bad Request");
        return;
      }
      const host = targetUrl.hostname;
      const port = Number(targetUrl.port) || 80;
      connectViaSocks5(this.proxy, host, port, 15_000)
        .then((upstream) => {
          this._track(upstream);
          const pathAndQuery = `${targetUrl.pathname || "/"}${targetUrl.search || ""}`;
          const headers = { ...req.headers };
          delete headers["proxy-connection"];
          delete headers["proxy-authorization"];
          const headLines = [`${req.method} ${pathAndQuery} HTTP/1.1`];
          for (const [k, v] of Object.entries(headers)) {
            if (v !== undefined) headLines.push(`${k}: ${Array.isArray(v) ? v.join(", ") : v}`);
          }
          upstream.write(`${headLines.join("\r\n")}\r\n\r\n`);
          req.pipe(upstream);
          upstream.pipe(req.socket);
          upstream.on("error", () => { try { req.socket.destroy(); } catch {} });
        })
        .catch((err) => {
          this._notifyUpstreamError(err);
          if (!res.headersSent) {
            res.writeHead(502, { "Content-Type": "text/plain" });
            res.end(`Proxy Bridge Error: ${err.message}`);
          }
        });
      return;
    }

    const headers = { ...req.headers };
    if (auth) headers["proxy-authorization"] = auth;
    const upstreamReq = http.request({
      host: this.proxy.host,
      port: this.proxy.port,
      method: req.method,
      path: req.url,
      headers
    }, (upstreamRes) => {
      res.writeHead(upstreamRes.statusCode || 502, upstreamRes.headers);
      upstreamRes.pipe(res);
    });
    upstreamReq.on("error", (err) => {
      this._notifyUpstreamError(err);
      if (!res.headersSent) {
        res.writeHead(502, { "Content-Type": "text/plain" });
        res.end(`Proxy Bridge Error: ${err.message}`);
      }
    });
    req.pipe(upstreamReq);
  }

  _handleConnect(req, clientSocket, head) {
    this._track(clientSocket);
    const target = String(req.url || "");
    const lastColon = target.lastIndexOf(":");
    const targetHost = lastColon > 0 ? target.slice(0, lastColon).replace(/^\[|\]$/g, "") : target;
    const targetPort = lastColon > 0 ? Number(target.slice(lastColon + 1)) : 443;

    if (this.proxy.scheme === "socks5") {
      connectViaSocks5(this.proxy, targetHost, targetPort, 15_000)
        .then((upstream) => {
          this._track(upstream);
          clientSocket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
          if (head && head.length) upstream.write(head);
          upstream.pipe(clientSocket);
          clientSocket.pipe(upstream);
          upstream.on("error", () => clientSocket.destroy());
          clientSocket.on("error", () => upstream.destroy());
        })
        .catch((err) => {
          this._notifyUpstreamError(err);
          try { clientSocket.write("HTTP/1.1 502 Bad Gateway\r\n\r\n"); } catch {}
          clientSocket.destroy();
        });
      return;
    }

    const upstream = this._track(net.connect(this.proxy.port, this.proxy.host));
    let connected = false;
    let buf = Buffer.alloc(0);

    upstream.once("connect", () => {
      const lines = [
        `CONNECT ${target} HTTP/1.1`,
        `Host: ${target}`
      ];
      const auth = this._authHeader();
      if (auth) lines.push(`Proxy-Authorization: ${auth}`);
      lines.push("Proxy-Connection: Keep-Alive", "", "");
      upstream.write(lines.join("\r\n"));
    });

    const onData = (chunk) => {
      if (connected) return;
      buf = Buffer.concat([buf, chunk]);
      const idx = buf.indexOf("\r\n\r\n");
      if (idx < 0) return;
      const headerPart = buf.subarray(0, idx).toString("utf8");
      const remainder = buf.subarray(idx + 4);
      upstream.off("data", onData);
      if (!/^HTTP\/1\.[01]\s+200\b/i.test(headerPart)) {
        this._notifyUpstreamError(new Error(`Upstream CONNECT failed: ${headerPart.split("\r\n")[0]}`));
        try { clientSocket.write("HTTP/1.1 502 Bad Gateway\r\n\r\n"); } catch {}
        clientSocket.destroy();
        upstream.destroy();
        return;
      }
      connected = true;
      clientSocket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      if (remainder.length) clientSocket.write(remainder);
      if (head && head.length) upstream.write(head);
      upstream.pipe(clientSocket);
      clientSocket.pipe(upstream);
    };

    upstream.on("data", onData);
    upstream.on("error", (err) => {
      this._notifyUpstreamError(err);
      if (!connected) {
        try { clientSocket.write("HTTP/1.1 502 Bad Gateway\r\n\r\n"); } catch {}
      }
      clientSocket.destroy();
    });
    clientSocket.on("error", () => upstream.destroy());
  }

  start() {
    return new Promise((resolve, reject) => {
      this.server = http.createServer((req, res) => this._handleHttpRequest(req, res));
      this.server.on("connect", (req, socket, head) => this._handleConnect(req, socket, head));
      this.server.on("connection", (socket) => this._track(socket));
      this.server.once("error", reject);
      this.server.listen(0, "127.0.0.1", () => {
        const addr = this.server.address();
        this.port = addr.port;
        resolve({
          host: "127.0.0.1",
          port: this.port,
          url: `http://127.0.0.1:${this.port}`
        });
      });
    });
  }

  close() {
    return new Promise((resolve) => {
      for (const sock of this.sockets) {
        try { sock.destroy(); } catch {}
      }
      this.sockets.clear();
      if (!this.server) return resolve();
      const srv = this.server;
      this.server = null;
      srv.close(() => resolve());
    });
  }
}

module.exports = { ProxyBridge };
