// Smoke the DEPLOYED Cloudflare Worker MCP (the OAuth remote transport) over the public internet.
// Needs no secrets — it checks what an MCP client sees before signing in:
//   • OAuth authorization-server metadata is served (DCR + PKCE S256 advertised);
//   • /mcp without a token is refused with 401 and a WWW-Authenticate challenge.
// The signed-in path needs a real OAuth grant (claude.ai / ChatGPT connector), so it is
// checked by connecting a client, not here. Local tool behaviour: `npx tsx mcp/smoke.ts` (stdio).
//
// Usage: npx tsx mcp/worker-smoke.ts            (default https://macc-mcp.nposypanko.workers.dev)
//        MCP_WORKER_URL=https://… npx tsx mcp/worker-smoke.ts
const BASE = (process.env.MCP_WORKER_URL || 'https://macc-mcp.nposypanko.workers.dev').replace(/\/$/, '');

let failures = 0;
const ok = (cond: boolean, msg: string) => {
  console.log(`  ${cond ? '✓' : '✗'} ${msg}`);
  if (!cond) failures++;
};

async function main() {
  console.log(`Worker: ${BASE}`);

  const metaRes = await fetch(`${BASE}/.well-known/oauth-authorization-server`);
  ok(metaRes.ok, `OAuth metadata → HTTP ${metaRes.status}`);
  if (metaRes.ok) {
    const meta = (await metaRes.json()) as Record<string, unknown>;
    ok(typeof meta.registration_endpoint === 'string', `dynamic client registration: ${meta.registration_endpoint}`);
    ok(typeof meta.authorization_endpoint === 'string' && typeof meta.token_endpoint === 'string', 'authorize + token endpoints advertised');
    const pkce = (meta.code_challenge_methods_supported as string[] | undefined) ?? [];
    ok(pkce.includes('S256'), `PKCE S256 supported (${pkce.join(', ') || 'none'})`);
  }

  const mcpRes = await fetch(`${BASE}/mcp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
  });
  ok(mcpRes.status === 401, `/mcp without a token → HTTP ${mcpRes.status} (expect 401)`);
  ok((mcpRes.headers.get('www-authenticate') ?? '').toLowerCase().startsWith('bearer'), 'WWW-Authenticate: Bearer challenge');

  console.log(failures ? `\nWORKER-SMOKE FAIL (${failures})` : '\nWORKER-SMOKE OK');
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
