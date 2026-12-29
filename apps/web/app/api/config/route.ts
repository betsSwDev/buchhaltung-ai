export const dynamic = "force-dynamic";
export function GET() {
  const {
    ENTRA_TENANT_ID: tenant,
    ENTRA_API_ID: api,
    ENTRA_SPA_ID: spa,
  } = process.env;
  if (!tenant || !api || !spa) return new Response(null, { status: 503 });
  return Response.json(
    { tenant, api, spa },
    { headers: { "Cache-Control": "no-store" } },
  );
}
