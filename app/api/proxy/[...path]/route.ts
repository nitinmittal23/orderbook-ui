const backendUrl = process.env.ORDERBOOK_API_URL ?? "http://127.0.0.1:3000";

async function proxy(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const source = new URL(request.url);
  const target = new URL(`/${path.join("/")}${source.search}`, backendUrl);
  const headers = new Headers();

  for (const name of ["content-type", "accept", "x-user-id", "idempotency-key"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  try {
    const response = await fetch(target, {
      method: request.method,
      headers,
      body: request.method === "GET" || request.method === "HEAD" ? undefined : await request.arrayBuffer(),
      cache: "no-store",
      signal: request.signal,
    });
    const contentType = response.headers.get("content-type") ?? "text/plain";
    const responseHeaders = new Headers({ "content-type": contentType });
    if (contentType.startsWith("text/event-stream")) {
      responseHeaders.set("cache-control", "no-cache, no-transform");
    }
    return new Response(response.body, {
      status: response.status,
      headers: responseHeaders,
    });
  } catch {
    return Response.json(
      { code: "BACKEND_UNAVAILABLE", message: `Cannot reach the Rust API at ${backendUrl}` },
      { status: 502 },
    );
  }
}

export const GET = proxy;
export const POST = proxy;
export const DELETE = proxy;
