import { NextRequest } from "next/server";
async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (!/^\/api\/v1\/(workspace|tasks|operations|invoices\/\d+)$/.test(path))
    return new Response(null, { status: 404 });
  if (
    req.headers.get("x-a2") !== "1" ||
    (req.headers.get("origin") &&
      new URL(req.headers.get("origin")!).host !== req.headers.get("host"))
  )
    return new Response(null, { status: 403 });
  if (!process.env.API_TOKEN || !process.env.API_URL)
    return new Response(null, { status: 503 });
  try {
    const r = await fetch(process.env.API_URL + path, {
      method: req.method,
      headers: {
        Authorization: "Bearer " + process.env.API_TOKEN,
        "Content-Type": "application/json",
      },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      body: req.method === "POST" ? await req.text() : undefined,
    });
    return new Response(r.body, {
      status: r.status,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}
export { proxy as GET, proxy as POST };
