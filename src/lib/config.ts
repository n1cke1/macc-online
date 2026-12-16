// Feature-flag boundary between the static core and the optional Supabase layer
// (sign-in for measure authoring / the AI connector; retired in W5). The core NEVER
// imports `src/lib/supabase` directly; it imports only this module and lazy gates.
// When the Supabase env vars are absent (the default), `collabEnabled` is false and
// auth + the Supabase client are never loaded, so the tool stays fully functional as
// a zero-backend static bundle. Comments moved to GitHub Discussions (W2, see below).
//
// NEXT_PUBLIC_* vars are inlined at build time by Next.js, so this resolves to a
// constant in the static export — no runtime backend probe.

export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
export const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

/** True only when a Supabase backend is configured. Gates the entire collab layer. */
export const collabEnabled = Boolean(supabaseUrl && supabaseAnonKey);

/**
 * Gates the measure-authoring layer (accordion editor + draft overlay). Off by
 * default so the anonymous static core never bundles the authoring chunk — which
 * pulls in the §2 schema, the AST→HF calc core and HyperFormula. Bundle hygiene
 * only: the feature itself is in scope (see docs/measure-authoring-prototype.md).
 * Build-time constant (NEXT_PUBLIC_* is inlined), so the chunk tree-shakes away
 * entirely when disabled.
 */
export const authoringEnabled = process.env.NEXT_PUBLIC_AUTHORING === '1';

/** Public URL of the hosted OAuth MCP (the Cloudflare Worker) for the «connect» helper.
 * Empty → the helper hides. Not a secret: it's the connector address users add to Claude. */
export const mcpConnectorUrl = process.env.NEXT_PUBLIC_MCP_URL ?? '';

/** OAuth providers offered for sign-in (email magic-link is always available). */
export const authProviders = ['linkedin_oidc', 'google'] as const;
export type OAuthProvider = (typeof authProviders)[number];

/**
 * Public discussion of measures lives in GitHub Discussions of the public data repo
 * (decision Q2: the Supabase comment layer is retired). One place for the repo and the
 * category, so a move (e.g. into koregen) changes one line. Commenting needs a GitHub account.
 */
export const discussionsRepo = 'n1cke1/koregen-macc';
export const discussionsRepoUrl = `https://github.com/${discussionsRepo}`;
/** Category slug used when a visitor starts a new discussion about a measure. */
export const discussionsCategory = 'general';

/**
 * Base URLs of the sites a measure's `see_also` links point at (W4c). One place per site, so
 * W5 (the curve moves into Koregen `/macc`) repoints or relativises it here. The English build of
 * Koregen lives under `/en` on the same domain.
 */
export const seeAlsoSites = {
  koregen: { base: 'https://koregen-energy.com', enPrefix: '/en' },
} as const;
