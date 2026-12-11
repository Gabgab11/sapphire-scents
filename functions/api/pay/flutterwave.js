// POST /api/pay/flutterwave: Flutterwave calls this when a payment completes.
// Set it in Flutterwave › Settings › Webhooks as https://www.shopsapphirescents.com/api/pay/flutterwave,
// with the same Secret hash as FLW_WEBHOOK_HASH. The message itself is never trusted:
// the payment is looked up again with Flutterwave before the order is marked paid.
import { json, naira } from '../../_lib/shop.js';
import { sendMail, canMail, teamEmail, firstName } from '../../_lib/order.js';
import { flwReady, flwLookup, flwPaid } from '../../_lib/flutterwave.js';
import { markPaid } from '../../_lib/orders.js';

const same = (a, b) => { a = String(a || ''); b = String(b || ''); let d = a.length ^ b.length; for (let i = 0; i < b.length; i++) d |= (a.charCodeAt(i) || 0) ^ b.charCodeAt(i); return d === 0 && b.length > 0; };

export async function onRequestPost({ request, env }) {
  if (!flwReady(env) || !env.FLW_WEBHOOK_HASH) return json(503, { ok: false });
  if (!same(request.headers.get('verif-hash'), env.FLW_WEBHOOK_HASH)) return json(401, { ok: false });
  let ev = {};
  try { ev = await request.json(); } catch (e) { return json(400, { ok: false }); }
  const e = ev.data || {};
  if ((ev.event || ev['event.type']) && !/charge\.completed|CARD_TRANSACTION|BANK_TRANSFER_TRANSACTION|ACCOUNT_TRANSACTION|USSD_TRANSACTION/i.test(ev.event || ev['event.type'])) return json(200, { ok: true });
  const ref = String(e.tx_ref || e.txRef || '');
  if (!/^SS-[A-Z0-9-]{4,30}$/.test(ref)) return json(200, { ok: true }); // not a website order
  let d;
  try { d = await flwLookup(env, ref, e.id); } catch (x) { console.error('flw webhook lookup', x.message); return json(500, { ok: false }); } // Flutterwave retries
  if (!flwPaid(d, ref)) return json(200, { ok: true });
  await markPaid(env, ref, { amount: Number(d.amount), paystackRef: `FLW ${d.id}` });
  if (!canMail(env)) return json(200, { ok: true });
  const c = d.customer || {}, m = d.meta || {}, amount = naira(Number(d.amount)), TO = teamEmail(env);
  try {
    await sendMail(env, { to: TO, replyTo: c.email, subject: `PAID order ${ref} – ${c.name || ''} – ${amount}`, text: `Paid website order ${ref}\nPaid ${amount} with Flutterwave (${d.payment_type || 'payment'}, transaction ${d.id})\n\nItems: ${m.items || ''}\nDeliver to: ${m.deliver_to || ''}\n\nName: ${c.name || ''}\nPhone: ${c.phone_number || ''}\nEmail: ${c.email || ''}\n\nDelivery cost to be agreed with the customer.` });
  } catch (x) { console.error('team mail', x.message); return json(500, { ok: false }); }
  try {
    if (c.email) await sendMail(env, { to: c.email, replyTo: TO, subject: `Payment received: Sapphire Scents order ${ref}`, text: `Hello ${firstName(c.name)},\n\nWe have received your payment of ${amount}. Thank you.\n\nOrder ${ref}\n${m.items || ''}\n\nThe Sapphire team will contact you to arrange delivery to ${m.deliver_to || 'your address'}.\n\nSapphire Scents\n${TO}` });
  } catch (x) { console.error('customer mail', x.message); }
  return json(200, { ok: true });
}
