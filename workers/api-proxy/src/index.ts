/**
 * Proxy HTTPS (workers.dev) → API Lightsail HTTP.
 * Evita mixed content desde Pages (HTTPS) sin comprar dominio.
 */
export interface Env {
  ORIGIN: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = (env.ORIGIN || 'http://3.145.177.172:8000').replace(/\/$/, '');
    const incoming = new URL(request.url);
    const target = new URL(incoming.pathname + incoming.search, origin + '/');

    const headers = new Headers(request.headers);
    headers.delete('host');

    let body: ArrayBuffer | null = null;
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      body = await request.arrayBuffer();
    }

    const upstream = await fetch(target.toString(), {
      method: request.method,
      headers,
      body,
      redirect: 'manual',
    });

    const out = new Headers(upstream.headers);
    // CORS: el navegador ve este Worker; reforzamos por si el origen no responde OPTIONS bien
    const reqOrigin = request.headers.get('Origin');
    if (reqOrigin) {
      out.set('Access-Control-Allow-Origin', reqOrigin);
      out.set('Access-Control-Allow-Credentials', 'true');
      out.set(
        'Access-Control-Allow-Headers',
        request.headers.get('Access-Control-Request-Headers') ||
          'Authorization, Content-Type',
      );
      out.set('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      out.set('Vary', 'Origin');
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: out });
    }

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: out,
    });
  },
};
