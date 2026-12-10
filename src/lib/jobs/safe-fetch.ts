import "server-only";

import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { request } from "node:https";
import { isIP, type LookupFunction } from "node:net";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";
import type { Readable } from "node:stream";

// Fetches a public HTTPS resource for the job search (postings, ATS boards, feeds)
// without letting a URL reach the deployment's own network: every connection is
// checked against the address it actually resolved to, so DNS rebinding and
// redirects to private hosts fail too.

export class UnsafeUrlError extends Error {
  constructor(reason: string) {
    super(`Unsafe URL: ${reason}`);
    this.name = "UnsafeUrlError";
  }
}

export class FetchFailedError extends Error {
  constructor(readonly status: number | null, reason: string) {
    super(`Fetch failed: ${reason}`);
    this.name = "FetchFailedError";
  }
}

function ipv4Private(address: string) {
  const [a, b] = address.split(".").map(Number);
  return (
    a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19))
  );
}

export function isPrivateAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) return ipv4Private(address);
  if (version !== 6) return true;
  const value = address.toLowerCase();
  const mapped = value.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return ipv4Private(mapped[1]!);
  return (
    value === "::" || value === "::1" ||
    value.startsWith("fc") || value.startsWith("fd") ||
    /^fe[89ab]/.test(value) || value.startsWith("ff") ||
    value.startsWith("64:ff9b") || value.startsWith("2001:db8")
  );
}

// Only public HTTPS URLs on the default port, without credentials.
export function assertPublicHttpsUrl(value: string | URL): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new UnsafeUrlError("invalid");
  }
  if (url.protocol !== "https:") throw new UnsafeUrlError("protocol");
  if (url.username || url.password) throw new UnsafeUrlError("credentials");
  if (url.port && url.port !== "443") throw new UnsafeUrlError("port");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && isPrivateAddress(host)) throw new UnsafeUrlError("address");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal") || host.endsWith(".local") || !host.includes(".")) {
    throw new UnsafeUrlError("host");
  }
  return url;
}

const guardedLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "", 0);
    const list = (addresses as unknown as LookupAddress[]).filter((entry) => !isPrivateAddress(entry.address));
    if (!list.length) return callback(new UnsafeUrlError("address"), "", 0);
    if ((options as { all?: boolean }).all) return (callback as unknown as (error: null, addresses: LookupAddress[]) => void)(null, list);
    return callback(null, list[0]!.address, list[0]!.family);
  });
};

type SafeResponse = { url: string; status: number; contentType: string; body: Buffer };

function decode(stream: Readable, encoding: string | undefined): Readable {
  switch (encoding?.toLowerCase()) {
    case "gzip":
    case "x-gzip":
      return stream.pipe(createGunzip());
    case "deflate":
      return stream.pipe(createInflate());
    case "br":
      return stream.pipe(createBrotliDecompress());
    default:
      return stream;
  }
}

function once(url: URL, accept: string, maxBytes: number, timeoutMs: number): Promise<SafeResponse & { location: string | null }> {
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        method: "GET",
        lookup: guardedLookup,
        timeout: timeoutMs,
        headers: {
          accept,
          "accept-encoding": "gzip, deflate, br",
          "accept-language": "es,en;q=0.8",
          "user-agent": "Mozilla/5.0 (compatible; PortfolioJobSearch/1.0)",
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const location = status >= 300 && status < 400 ? res.headers.location ?? null : null;
        if (location) {
          res.resume();
          return resolve({ url: url.href, status, contentType: "", body: Buffer.alloc(0), location });
        }
        const declared = Number(res.headers["content-length"] ?? 0);
        if (declared > maxBytes) {
          res.destroy();
          return reject(new FetchFailedError(status, "too-large"));
        }
        const body = decode(res, res.headers["content-encoding"]);
        const parts: Buffer[] = [];
        let size = 0;
        body.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > maxBytes) {
            res.destroy();
            body.destroy();
            reject(new FetchFailedError(status, "too-large"));
            return;
          }
          parts.push(chunk);
        });
        body.on("error", () => reject(new FetchFailedError(status, "body")));
        body.on("end", () => resolve({ url: url.href, status, contentType: String(res.headers["content-type"] ?? ""), body: Buffer.concat(parts), location: null }));
      },
    );
    req.on("timeout", () => req.destroy(new FetchFailedError(null, "timeout")));
    req.on("error", (error) => reject(error instanceof UnsafeUrlError || error instanceof FetchFailedError ? error : new FetchFailedError(null, "network")));
    req.end();
  });
}

export async function safeFetch(
  input: string | URL,
  { accept = "text/html,application/json;q=0.9,*/*;q=0.5", maxBytes = 3_000_000, timeoutMs = 12_000, maxRedirects = 3 } = {},
): Promise<SafeResponse> {
  let url = assertPublicHttpsUrl(input);
  for (let redirects = 0; ; redirects += 1) {
    const response = await once(url, accept, maxBytes, timeoutMs);
    if (!response.location) {
      if (response.status < 200 || response.status >= 300) throw new FetchFailedError(response.status, "status");
      return { url: response.url, status: response.status, contentType: response.contentType, body: response.body };
    }
    if (redirects >= maxRedirects) throw new FetchFailedError(response.status, "redirects");
    url = assertPublicHttpsUrl(new URL(response.location, url));
  }
}

export async function safeFetchJson<T = unknown>(input: string | URL, options: { maxBytes?: number; timeoutMs?: number } = {}): Promise<T> {
  const response = await safeFetch(input, { ...options, accept: "application/json" });
  try {
    return JSON.parse(response.body.toString("utf8")) as T;
  } catch {
    throw new FetchFailedError(response.status, "json");
  }
}
