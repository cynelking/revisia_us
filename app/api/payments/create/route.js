import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { authFrom } from '@/lib/supabase';
import { PRICES } from '@/lib/plans';
export const runtime = 'nodejs';
export async function POST(request) {
  try {
    const { sb, user } = await authFrom(request);
    if (!user) return NextResponse.json({ error: 'Connectez-vous pour effectuer un paiement.' }, { status: 401 });
    const body = await request.json();
    const kind = String(body.kind || 'subscription'); const plan = String(body.plan || '');
    let amount, description, metadata;
    if (kind === 'subscription' && PRICES[plan]) {
      amount = PRICES[plan]; description = `RevisIA ${plan === 'premium' ? 'Premium' : 'Etablissement'} - 30 jours`;
      metadata = { kind, plan, user_id: user.id };
    } else return NextResponse.json({ error: 'Formule invalide.' }, { status: 400 });
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!serviceKey) throw new Error('SUPABASE_SERVICE_ROLE_KEY manque dans .env.local.');
    const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, serviceKey, { auth: { persistSession: false } });
    const secret = process.env.ALPHAPAY_SECRET_KEY;
    if (!secret) throw new Error('La clé ALPHAPAY_SECRET_KEY manque dans .env.local.');
    const orderId = randomUUID();
    const { error: insertError } = await admin.from('payment_orders').insert({ id: orderId, user_id: user.id, kind, plan, amount, currency: 'XOF', provider: 'alphapay', status: 'pending', metadata });
    if (insertError) throw insertError;
    const origin = new URL(request.url).origin;
    const response = await fetch('https://api.alphapay.me/api/v1/checkout-sessions/', {
      method: 'POST', headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json', 'Idempotency-Key': orderId },
      body: JSON.stringify({ amount: String(amount), currency: 'XOF', description: `${description} [${orderId}]`, customer_email: user.email || undefined, customer_name: user.user_metadata?.name || user.email || 'Utilisateur RevisIA', return_url: `${origin}/payment/return?order=${orderId}`, metadata: { ...metadata, order_id: orderId } })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.success === false) {
      await admin.from('payment_orders').update({ status: 'failed', provider_payload: payload }).eq('id', orderId);
      return NextResponse.json({ error: payload.message || payload.detail || 'AlphaPay n’a pas pu créer la session.' }, { status: 502 });
    }
    const session = payload.data || payload;
    if (!session.checkout_url) throw new Error('AlphaPay n’a pas retourné de lien checkout. Vérifiez votre compte marchand.');
    const { error: updateError } = await admin.from('payment_orders').update({ provider_reference: session.id || session.slug || orderId, checkout_url: session.checkout_url, provider_payload: payload }).eq('id', orderId);
    if (updateError) throw updateError;
    return NextResponse.json({ orderId, checkoutUrl: session.checkout_url });
  } catch (error) {
    console.error('[payments/create]', error);
    return NextResponse.json({ error: error.message || 'Impossible de démarrer le paiement.' }, { status: 500 });
  }
}
