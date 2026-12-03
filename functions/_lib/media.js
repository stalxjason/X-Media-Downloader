const DROP_HEADERS = new Set([
  'host', 'connection', 'content-length', 'origin', 'referer', 'cookie',
  'authorization', 'x-twitter-cookie', 'accept-encoding',
  'cf-connecting-ip', 'cf-ipcountry', 'cf-ray', 'cf-visitor',
  'x-forwarded-for', 'x-forwarded-proto', 'x-forwarded-host',
]);

export function createMediaHandler(origin, prefix) {
  return async function onRequest({ request }) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
    }

    const incomingUrl = new URL(request.url);
    const upstreamUrl = origin + incomingUrl.pathname.slice(prefix.length) + incomingUrl.search;
    const headers = new Headers();
    request.headers.forEach((value, key) => {
      if (!DROP_HEADERS.has(key.toLowerCase())) headers.set(key, value);
    });

    try {
      const upstream = await fetch(upstreamUrl, {
        method: request.method,
        headers,
        redirect: 'follow',
      });
      const responseHeaders = new Headers(upstream.headers);
      responseHeaders.delete('set-cookie');
      responseHeaders.set('x-content-type-options', 'nosniff');
      // 直接透传 body，保留 Range / Content-Range，避免大视频先完整读入内存。
      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: responseHeaders,
      });
    } catch (error) {
      console.error('media upstream failed:', error instanceof Error ? error.message : String(error));
      return new Response('Bad Gateway', { status: 502 });
    }
  };
}
