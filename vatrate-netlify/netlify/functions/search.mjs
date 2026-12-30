import { getStore } from "@netlify/blobs";

const STORE_NAME = "vatrate-private-data";
const DATA_KEY = "records-v1";
const PAGE_MAX = 40;
const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 90;

// Best-effort per-instance throttle. For stronger distributed rate limiting,
// add a Netlify WAF rule or an external rate-limit service at the edge.
const requestBuckets = new Map();
let cachedRecords = null;
let cachedAt = 0;
const CACHE_TTL_MS = 30_000;

function json(data, status=200, extraHeaders={}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...extraHeaders,
    },
  });
}

function allowRequest(ip) {
  const now = Date.now();
  const bucket = requestBuckets.get(ip) || { start: now, count: 0 };
  if (now - bucket.start >= WINDOW_MS) {
    bucket.start = now;
    bucket.count = 0;
  }
  bucket.count += 1;
  requestBuckets.set(ip, bucket);
  // Keep the in-memory map bounded.
  if (requestBuckets.size > 5000) {
    for (const [key, value] of requestBuckets) {
      if (now - value.start > WINDOW_MS) requestBuckets.delete(key);
    }
  }
  return bucket.count <= MAX_REQUESTS_PER_WINDOW;
}

export default async (request, context) => {
  if (request.method !== "GET") {
    return json({ error: "Method not allowed" }, 405, { allow: "GET" });
  }

  const ip = context.ip || "unknown";
  if (!allowRequest(ip)) {
    return json({ error: "Too many requests. Please wait and try again." }, 429, {
      "retry-after": "60",
    });
  }

  try {
    const url = new URL(request.url);
    const q = (url.searchParams.get("q") || "").trim().toLocaleLowerCase("en");
    const vat = url.searchParams.get("vat") || "All";
    const vds = url.searchParams.get("vds") || "All";
    const rate = url.searchParams.get("rate") || "All";
    const page = Math.max(1, Math.min(1000, Number.parseInt(url.searchParams.get("page") || "1", 10) || 1));
    const limit = Math.max(1, Math.min(PAGE_MAX, Number.parseInt(url.searchParams.get("limit") || String(PAGE_MAX), 10) || PAGE_MAX));

    if (q.length > 100) return json({ error: "Search query is too long." }, 400);
    if (!["All", "Yes", "No", "Not specified"].includes(vds)) return json({ error: "Invalid VDS filter." }, 400);
    if (!["All", "has", "missing"].includes(rate)) return json({ error: "Invalid rate filter." }, 400);
    if (vat !== "All" && (!Number.isFinite(Number(vat)) || Number(vat) < 0 || Number(vat) > 100)) {
      return json({ error: "Invalid VAT filter." }, 400);
    }

    let records = cachedRecords;
    if (!records || Date.now() - cachedAt > CACHE_TTL_MS) {
      const store = getStore(STORE_NAME);
      records = await store.get(DATA_KEY, { type: "json", consistency: "strong" });
      if (Array.isArray(records)) {
        cachedRecords = records;
        cachedAt = Date.now();
      }
    }
    if (!Array.isArray(records)) {
      return json({ error: "Tax data is not initialized. Follow the deployment guide to seed the private store." }, 503);
    }

    const matches = records.filter((record) => {
      const searchable = [record.name, record.code, record.supply, record.remarks]
        .map((value) => value ?? "").join(" ").toLocaleLowerCase("en");
      return (!q || searchable.includes(q))
        && (vat === "All" || (record.rate !== null && Number(record.rate) === Number(vat)))
        && (vds === "All" || record.vds === vds)
        && (rate === "All" || (rate === "has" ? record.rate !== null : record.rate === null));
    });

    const start = (page - 1) * limit;
    const items = matches.slice(start, start + limit);
    return json({
      items,
      total: matches.length,
      totalRecords: records.length,
      page,
      pageSize: limit,
      hasMore: start + items.length < matches.length,
    });
  } catch (error) {
    console.error("Vatrate search error:", error);
    return json({ error: "Search is temporarily unavailable." }, 500);
  }
};
