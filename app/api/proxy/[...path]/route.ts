const backendUrl = process.env.ORDERBOOK_API_URL ?? "http://127.0.0.1:3000";
const standbyUrl = process.env.ORDERBOOK_STANDBY_API_URL;

async function pickBackend(signal: AbortSignal): Promise<string | undefined> {
  if (!standbyUrl || standbyUrl === backendUrl) return backendUrl;

  for (const url of [backendUrl, standbyUrl]) {
    signal.throwIfAborted();
    try {
      const health = await fetch(new URL("/health", url), {
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.any([signal, AbortSignal.timeout(750)]),
      });
      const body = await health.text();
      if (health.ok && body === "ok") return url;
    } catch {
      // The other instance may have taken over.
    }
  }
}

function backendUnavailable() {
  return Response.json(
    { code: "BACKEND_UNAVAILABLE", message: "Cannot reach an active Rust API" },
    { status: 502 },
  );
}

async function proxy(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const source = new URL(request.url);
  const headers = new Headers();

  for (const name of ["content-type", "accept", "x-user-id", "idempotency-key"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  try {
    const origin = await pickBackend(request.signal);
    if (!origin) return backendUnavailable();
    const target = new URL(origin);
    target.pathname = `/${path.join("/")}`;
    target.search = source.search;
    const response = await fetch(target, {
      method: request.method,
      headers,
      body: request.method === "GET" || request.method === "HEAD" ? undefined : await request.arrayBuffer(),
      cache: "no-store",
      signal: request.signal,
    });
    const contentType = response.headers.get("content-type") ?? "text/plain";
    if (contentType.toLowerCase().startsWith("text/html")) {
      await response.body?.cancel();
      return backendUnavailable();
    }
    const responseHeaders = new Headers({ "content-type": contentType });
    if (contentType.startsWith("text/event-stream")) {
      responseHeaders.set("cache-control", "no-cache, no-transform");
    }
    return new Response(response.body, {
      status: response.status,
      headers: responseHeaders,
    });
  } catch {
    // The selected backend may already have received the request. Send it only once.
    return backendUnavailable();
  }
}

export const GET = proxy;
export const POST = proxy;
export const DELETE = proxy;
