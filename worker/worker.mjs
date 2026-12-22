// Stateless Cloudflare Worker. Do not log request content or Telegram credentials.
const ORIGINS = new Set(['https://advadda.ru', 'https://www.advadda.ru']);
const NEEDS = new Map([
  ['identity', 'Айдентика'], ['site', 'Сайт'], ['motion', 'Моушн'],
  ['print', 'Носители'], ['subcontract', 'Субподряд для студии']
]);
const BUDGETS = new Set(['Пока не знаю', 'до 30 000 ₽', '30 000 – 70 000 ₽',
  '70 000 – 150 000 ₽', 'больше 150 000 ₽']);
const MAX_BYTES = 16384;
function headers(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin', 'Cache-Control': 'no-store'
  };
}
function json(origin, status, ok, error) {
  return new Response(JSON.stringify(ok ? {ok: true} : {ok: false, error}), {
    status, headers: {...headers(origin), 'Content-Type': 'application/json; charset=utf-8'}
  });
}
function validated(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const field = (key, max) => typeof value[key] === 'string' && value[key].trim().length > 0 &&
    value[key].trim().length <= max ? value[key].trim() : null;
  const name = field('name', 100), contact = field('contact', 150), message = field('message', 1500);
  if (!name || !contact || !message || value.website !== '' ||
      !Array.isArray(value.need) || value.need.length > NEEDS.size ||
      value.need.some(item => !NEEDS.has(item)) || !BUDGETS.has(value.budget)) return null;
  return {name, contact, message, need: [...new Set(value.need)], budget: value.budget};
}
async function readJson(request) {
  if (!request.body) throw new Error('Empty request');
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', {fatal: true, ignoreBOM: false});
  let bytes = 0, text = '';
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BYTES) { await reader.cancel(); throw new Error('Too large'); }
      text += decoder.decode(value, {stream: true});
    }
    text += decoder.decode();
    return JSON.parse(text);
  } finally { reader.releaseLock(); }
}
export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    if (!ORIGINS.has(origin)) return new Response('Forbidden', {status: 403});
    if (new URL(request.url).pathname !== '/api/lead') return json(origin, 404, false, 'not_found');
    if (request.method === 'OPTIONS') return new Response(null, {status: 204, headers: headers(origin)});
    if (request.method !== 'POST') return json(origin, 405, false, 'method_not_allowed');
    if (!(request.headers.get('Content-Type') || '').toLowerCase().startsWith('application/json'))
      return json(origin, 415, false, 'unsupported_type');
    if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID || !env.LEAD_RATE_LIMITER)
      return json(origin, 503, false, 'not_configured');
    try {
      const ip = request.headers.get('CF-Connecting-IP');
      if (!ip) return json(origin, 400, false, 'invalid_request');
      const limit = await env.LEAD_RATE_LIMITER.limit({key: ip});
      if (!limit.success) return json(origin, 429, false, 'rate_limited');
    } catch { return json(origin, 503, false, 'unavailable'); }
    let data;
    try { data = validated(await readJson(request)); } catch {}
    if (!data) return json(origin, 400, false, 'invalid_form');
    const text = [
      'Новая заявка с advadda.ru', '',
      'Имя: ' + data.name, 'Контакт: ' + data.contact,
      'Что нужно: ' + (data.need.map(value => NEEDS.get(value)).join(', ') || '—'),
      'Бюджет: ' + data.budget, '', data.message
    ].join('\n');
    try {
      const sent = await fetch('https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/sendMessage', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({chat_id: env.TELEGRAM_CHAT_ID, text, link_preview_options: {is_disabled: true}}),
        signal: AbortSignal.timeout(10000)
      });
      const result = await sent.json();
      if (!sent.ok || result.ok !== true) return json(origin, 502, false, 'delivery_failed');
      return json(origin, 200, true);
    } catch { return json(origin, 502, false, 'delivery_failed'); }
  }
};
