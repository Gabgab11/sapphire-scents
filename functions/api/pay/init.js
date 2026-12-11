// POST /api/pay/init: checks the order against live prices, opens a payment page and returns its link.
// Flutterwave is the main payment platform; Paystack is used only if Flutterwave isn't set up.
// GET tells the checkout whether paying online is switched on.
import { json, naira } from '../../_lib/shop.js';
import { clean, buildOrder, place } from '../../_lib/order.js';
import { payReady, payMode, paystack, newRef } from '../../_lib/paystack.js';
import { flwReady, flwMode, flw } from '../../_lib/flutterwave.js';
import { saveOrder } from '../../_lib/orders.js';

const provider = env => flwReady(env) ? 'flutterwave' : payReady(env) ? 'paystack' : null;

export const onRequestGet = ({ env }) => {
  const p = provider(env);
  return json(200, { enabled: !!p, provider: p, mode: p === 'flutterwave' ? flwMode(env) : p ? payMode(env) : null });
};

export async function onRequestPost({ request, env }) {
  const p = provider(env);
  if (!p) return json(503, { ok: false, error: 'Online payment is not switched on yet' });
  let b = {};
  try { b = await request.json(); } catch (e) {}
  if (clean(b.website)) return json(400, { ok: false, error: 'Unknown request' });
  // While the payment account is in test mode, only the team's test checkouts may use it
  const testing = p === 'flutterwave' ? flwMode(env) === 'test' : payMode(env) === 'test';
  if (testing && b.test !== true) return json(503, { ok: false, error: 'Card payment is being switched on. Please tap Pay via WhatsApp for now.' });
  try {
    const o = await buildOrder(env, b);
    if (o.error) return json(o.error[0], { ok: false, error: o.error[1] });
    const { cu, items, total } = o;
    const ref = newRef();
    const origin = new URL(request.url).origin;
    const itemText = items.map(i => `${i.name}${i.opt ? ' (' + i.opt + ')' : ''} × ${i.qty}`).join(', ');
    let url;
    if (p === 'flutterwave') {
      const d = await flw(env, '/payments', {
        method: 'POST',
        body: JSON.stringify({
          tx_ref: ref,
          amount: String(total),
          currency: 'NGN',
          redirect_url: `${origin}/checkout?paid=1`,
          customer: { email: cu.email, name: cu.name, phonenumber: cu.phone },
          customizations: { title: 'Sapphire Scents', description: `Order ${ref} · ${naira(total)}` },
          meta: { order: ref, total: String(total), items: itemText.slice(0, 250), deliver_to: place(cu).slice(0, 250) }
        })
      });
      url = d.link;
    } else {
      const d = await paystack(env, '/transaction/initialize', {
        method: 'POST',
        body: JSON.stringify({
          email: cu.email, amount: Math.round(total * 100), currency: 'NGN', reference: ref,
          callback_url: `${origin}/checkout?paid=1`,
          metadata: {
            order: ref, customer: cu, items, total, cancel_action: `${origin}/checkout`,
            custom_fields: [
              { display_name: 'Customer', variable_name: 'customer', value: `${cu.name} · ${cu.phone}` },
              { display_name: 'Deliver to', variable_name: 'deliver_to', value: place(cu) },
              { display_name: 'Items', variable_name: 'items', value: itemText.slice(0, 900) }
            ]
          }
        })
      });
      url = d.authorization_url;
    }
    await saveOrder(env, { ref, channel: p, status: 'awaiting_payment', cu, items, total });
    return json(200, { ok: true, ref, total, url, provider: p });
  } catch (e) {
    console.error('pay init', e.message);
    return json(502, { ok: false, error: 'Payment could not start. Please try again, or tap Pay via WhatsApp.' });
  }
}
