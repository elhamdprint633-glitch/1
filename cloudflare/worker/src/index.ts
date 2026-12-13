export interface Env {
  DB: D1Database;
  DESKTOP_KEY: string;
  PHONE_KEY: string;
  ALLOWED_ORIGIN?: string;
  API_VERSION: string;
}

const json = (request: Request, body: unknown, status = 200): Response => {
  const origin = request.headers.get('Origin');
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  if (origin) { headers.set('Access-Control-Allow-Origin', origin); headers.set('Vary', 'Origin'); }
  headers.set('Access-Control-Allow-Headers', 'Content-Type, X-Desktop-Key, X-Phone-Key, Idempotency-Key');
  headers.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, OPTIONS');
  return new Response(JSON.stringify(body), { status, headers });
};
const text = (value: unknown, max = 500): string => String(value ?? '').trim().slice(0, max);
const now = () => new Date().toISOString();
const id = () => crypto.randomUUID();
const equalSecret = (left: string, right: string): boolean => {
  if (left.length !== right.length) return false;
  let result = 0;
  for (let index = 0; index < left.length; index += 1) result |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return result === 0;
};
const desktopAuth = (request: Request, env: Env): boolean => Boolean(env.DESKTOP_KEY && equalSecret(request.headers.get('X-Desktop-Key') ?? '', env.DESKTOP_KEY));
const phoneAuth = (request: Request, env: Env): boolean => Boolean(env.PHONE_KEY && equalSecret(request.headers.get('X-Phone-Key') ?? '', env.PHONE_KEY));
const unauthorized = (request: Request) => json(request, { error: 'مفتاح الوصول غير صالح أو غير معد' }, 401);
const orderView = (row: Record<string, unknown>) => ({
  id: row.id, externalId: row.id, number: row.number, customerName: row.customer_name, phone: row.phone, address: row.address,
  products: row.products_json, quantity: row.quantity, pricingStatus: row.pricing_status, designStatus: row.design_status, stage: row.stage,
  total: Number(row.total_piasters ?? 0) / 100, setupFee: Number(row.setup_fee_piasters ?? 0) / 100, trackingToken: row.tracking_token,
  notes: row.notes, archived: Boolean(row.archived), createdAt: row.created_at, updatedAt: row.updated_at,
});
async function event(env: Env, orderId: string, type: string, payload: unknown): Promise<void> {
  await env.DB.prepare('INSERT INTO order_events(id,order_id,event_type,payload_json,created_at) VALUES(?,?,?,?,?)').bind(id(), orderId, type, JSON.stringify(payload), now()).run();
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') return json(request, {}, 204);
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/$/, '') || '/';
    try {
      if (path === '/health' && request.method === 'GET') return json(request, { ok: true, service: 'alhamd-print-orders', apiVersion: env.API_VERSION ?? '1', database: Boolean(env.DB), time: now() });
      if (path === '/api/catalog' && request.method === 'GET') {
        const row = await env.DB.prepare('SELECT payload_json,published_at FROM catalog ORDER BY published_at DESC LIMIT 1').first();
        return json(request, row ? { ...JSON.parse(String(row.payload_json)), publishedAt: row.published_at } : { products: [], categories: [], publishedAt: null });
      }
      if (path === '/api/catalog' && request.method === 'PUT') {
        if (!desktopAuth(request, env)) return unauthorized(request);
        const payload = await request.json() as Record<string, unknown>;
        await env.DB.prepare('INSERT INTO catalog(id,payload_json,published_at) VALUES(?,?,?)').bind(id(), JSON.stringify(payload), now()).run();
        return json(request, { ok: true, publishedAt: now() });
      }
      if (path === '/api/orders' && request.method === 'POST') {
        const input = await request.json() as Record<string, unknown>;
        const customerName = text(input.customerName, 120); const phone = text(input.phone, 40); const products = typeof input.products === 'string' ? text(input.products, 5000) : JSON.stringify(input.products ?? []).slice(0, 5000); const quantity = Number(input.quantity ?? 1);
        if (!customerName || !/^\+?[0-9\s()-]{7,30}$/.test(phone) || !products || !Number.isFinite(quantity) || quantity <= 0 || quantity > 10000000) return json(request, { error: 'بيانات الطلب غير مكتملة أو غير صالحة' }, 422);
        const orderId = id(); const number = `WEB-${Date.now().toString().slice(-8)}`; const trackingToken = id().replaceAll('-', '');
        const timestamp = now();
        await env.DB.prepare('INSERT INTO orders(id,number,customer_name,phone,address,products_json,quantity,tracking_token,notes,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)').bind(orderId, number, customerName, phone, text(input.address, 300), products, quantity, trackingToken, text(input.notes, 1500), timestamp, timestamp).run();
        await event(env, orderId, 'received', { source: 'portal' });
        return json(request, { id: orderId, number, trackingToken, trackingUrl: `/track/${trackingToken}`, status: 'received', message: 'تم استلام الطلب. لا يعني ذلك اعتماد السعر أو استلام التصميم.' }, 201);
      }
      if (path === '/api/orders' && request.method === 'GET') {
        if (!desktopAuth(request, env)) return unauthorized(request);
        const since = text(url.searchParams.get('since'), 40);
        const query = since ? 'SELECT * FROM orders WHERE updated_at > ? ORDER BY updated_at ASC LIMIT 500' : 'SELECT * FROM orders ORDER BY created_at DESC LIMIT 500';
        const result = await (since ? env.DB.prepare(query).bind(since) : env.DB.prepare(query)).all();
        return json(request, (result.results ?? []).map(row => orderView(row as Record<string, unknown>)));
      }
      const trackMatch = path.match(/^\/(?:api\/track|track)\/([a-f0-9]{32})$/);
      if (trackMatch && request.method === 'GET') {
        const row = await env.DB.prepare('SELECT * FROM orders WHERE tracking_token=?').bind(trackMatch[1]).first();
        if (!row) return json(request, { error: 'رابط التتبع غير موجود' }, 404);
        return json(request, orderView(row as Record<string, unknown>));
      }
      const decisionMatch = path.match(/^\/api\/orders\/([a-f0-9-]+)\/decision$/);
      if (decisionMatch && request.method === 'POST') {
        const input = await request.json() as Record<string, unknown>; const token = text(input.trackingToken, 32); const decision = text(input.decision, 10);
        if (!['accepted', 'rejected'].includes(decision)) return json(request, { error: 'قرار غير صالح' }, 422);
        const row = await env.DB.prepare('SELECT id,pricing_status FROM orders WHERE id=? AND tracking_token=?').bind(decisionMatch[1], token).first();
        if (!row) return json(request, { error: 'الطلب أو رمز التتبع غير صالح' }, 404);
        if (row.pricing_status !== 'sent') return json(request, { error: 'لا يوجد سعر بانتظار الموافقة' }, 409);
        const timestamp = now(); await env.DB.prepare('UPDATE orders SET pricing_status=?,stage=?,updated_at=? WHERE id=?').bind(decision, decision === 'accepted' ? 'design' : 'approval', timestamp, decisionMatch[1]).run(); await event(env, decisionMatch[1], `price-${decision}`, {});
        return json(request, { ok: true, pricingStatus: decision, updatedAt: timestamp });
      }
      const orderMatch = path.match(/^\/api\/orders\/([a-f0-9-]+)$/);
      if (orderMatch && request.method === 'PATCH') {
        if (!desktopAuth(request, env)) return unauthorized(request);
        const input = await request.json() as Record<string, unknown>; const allowed = ['pricingStatus', 'designStatus', 'stage', 'total', 'setupFee', 'notes', 'archived']; const updates: string[] = []; const values: unknown[] = [];
        for (const key of allowed) {
          if (!(key in input)) continue;
          const column = { pricingStatus: 'pricing_status', designStatus: 'design_status', stage: 'stage', total: 'total_piasters', setupFee: 'setup_fee_piasters', notes: 'notes', archived: 'archived' }[key] as string;
          updates.push(`${column}=?`); values.push(key === 'total' || key === 'setupFee' ? Math.max(0, Math.round(Number(input[key]) * 100)) : key === 'archived' ? (input[key] ? 1 : 0) : text(input[key], 1500));
        }
        if (!updates.length) return json(request, { error: 'لا توجد تغييرات صالحة' }, 422);
        values.push(now(), orderMatch[1]); await env.DB.prepare(`UPDATE orders SET ${updates.join(',')},updated_at=? WHERE id=?`).bind(...values).run(); await event(env, orderMatch[1], 'desktop-update', input);
        return json(request, { ok: true, updatedAt: now() });
      }
      if (path === '/api/phone/pair' && request.method === 'POST') {
        if (!phoneAuth(request, env)) return unauthorized(request);
        const input = await request.json() as Record<string, unknown>; const fingerprint = text(input.fingerprint, 160); const name = text(input.name, 100);
        if (!fingerprint || !name) return json(request, { error: 'بيانات الجهاز مطلوبة' }, 422);
        const deviceId = id(); await env.DB.prepare('INSERT INTO phone_devices(id,device_name,device_fingerprint,permissions_json,paired_at) VALUES(?,?,?,?,?) ON CONFLICT(device_fingerprint) DO UPDATE SET device_name=excluded.device_name,active=1').bind(deviceId, name, fingerprint, JSON.stringify(input.permissions ?? ['read']), now()).run();
        return json(request, { ok: true, deviceId, mode: 'polling', note: 'هذه الخدمة تستخدم فحصًا دوريًا وليست Push Notification' });
      }
      if (path === '/api/phone/notifications' && request.method === 'GET') {
        if (!phoneAuth(request, env)) return unauthorized(request);
        const deviceId = text(url.searchParams.get('deviceId'), 80); const result = await env.DB.prepare('SELECT * FROM phone_notifications WHERE (device_id=? OR device_id IS NULL) AND read_at IS NULL ORDER BY created_at DESC LIMIT 50').bind(deviceId).all();
        return json(request, { mode: 'polling', realtime: false, notifications: result.results ?? [], serverTime: now() });
      }
      return json(request, { error: 'المسار غير موجود', path }, 404);
    } catch (error) {
      console.error('worker-error', error instanceof Error ? error.message : 'unknown');
      return json(request, { error: 'حدث خطأ داخلي. لم يتم تأكيد العملية.' }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
