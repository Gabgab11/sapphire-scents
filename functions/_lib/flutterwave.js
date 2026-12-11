// Flutterwave (v3 Standard checkout). Cloudflare Pages › Settings › Variables and secrets:
//   FLW_SECRET_KEY   – FLWSECK_TEST-… while testing, FLWSECK-… when live
//   FLW_WEBHOOK_HASH – any long random text; type the same text in Flutterwave › Settings › Webhooks › Secret hash
export const flwReady = env => !!(env.FLW_SECRET_KEY && /^FLWSECK(_TEST)?-/.test(env.FLW_SECRET_KEY));
export const flwMode = env => (env.FLW_SECRET_KEY || '').startsWith('FLWSECK_TEST-') ? 'test' : 'live';

export async function flw(env, path, init = {}) {
  const r = await fetch('https://api.flutterwave.com/v3' + path, {
    ...init,
    headers: { Authorization: `Bearer ${env.FLW_SECRET_KEY}`, 'Content-Type': 'application/json', ...(init.headers || {}) }
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.status !== 'success') throw new Error('Flutterwave ' + r.status + ' ' + (j.message || ''));
  return j.data;
}

// A payment counts only if Flutterwave says it succeeded, in naira, for this order, for the full amount
export function flwPaid(d, ref) {
  const total = Number((d.meta && d.meta.total) || 0);
  return !!d && d.status === 'successful' && d.currency === 'NGN' && d.tx_ref === ref && total > 0 && Number(d.amount) >= total;
}

// Look a payment up by Flutterwave's transaction id when we have it, otherwise by our order number
export async function flwLookup(env, ref, id) {
  if (id && /^\d{1,20}$/.test(String(id))) return flw(env, `/transactions/${id}/verify`);
  return flw(env, `/transactions/verify_by_reference?tx_ref=${encodeURIComponent(ref)}`);
}
