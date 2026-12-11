// GET /api/pay/verify?reference=SS-…[&transaction_id=…]: asks the payment platform (never the browser)
// whether the payment went through, then marks the order paid.
import { json, naira } from '../../_lib/shop.js';
import { clean, orderLines } from '../../_lib/order.js';
import { payReady, paystack } from '../../_lib/paystack.js';
import { flwReady, flwLookup, flwPaid } from '../../_lib/flutterwave.js';
import { markPaid } from '../../_lib/orders.js';

export async function onRequestGet({ request, env }) {
  const q = new URL(request.url).searchParams;
  const ref = clean(q.get('reference') || q.get('tx_ref'), 40);
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(ref)) return json(400, { ok: false, error: 'Missing payment reference' });
  try {
    if (flwReady(env)) {
      const d = await flwLookup(env, ref, clean(q.get('transaction_id'), 20));
      const paid = flwPaid(d, ref);
      if (paid) await markPaid(env, ref, { amount: Number(d.amount), paystackRef: `FLW ${d.id}` });
      const c = d.customer || {}, m = d.meta || {};
      return json(200, {
        ok: true, paid, status: d.status, ref, amount: Number(d.amount), amountText: naira(Number(d.amount)),
        name: c.name || '', phone: c.phone_number || '', email: c.email || '', lines: m.items ? '• ' + m.items : ''
      });
    }
    if (!payReady(env)) return json(503, { ok: false, error: 'Online payment is not switched on yet' });
    const d = await paystack(env, '/transaction/verify/' + encodeURIComponent(ref));
    const m = d.metadata || {};
    const paid = d.status === 'success' && d.currency === 'NGN' && d.amount === Math.round((m.total || 0) * 100);
    if (paid && m.order) await markPaid(env, m.order, { amount: d.amount / 100, paystackRef: d.reference });
    const cu = m.customer || {};
    return json(200, {
      ok: true, paid, status: d.status, ref, amount: d.amount / 100, amountText: naira(d.amount / 100),
      name: cu.name || '', phone: cu.phone || '', email: cu.email || d.customer?.email || '',
      lines: Array.isArray(m.items) ? orderLines(m.items) : ''
    });
  } catch (e) {
    console.error('pay verify', e.message);
    return json(502, { ok: false, error: 'Could not check the payment right now' });
  }
}
