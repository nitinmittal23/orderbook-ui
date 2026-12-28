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
    });
    return new Response(response.body, {
      status: response.status,
      headers: { "content-type": response.headers.get("content-type") ?? "text/plain" },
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
