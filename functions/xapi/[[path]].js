const API_ORIGIN = 'https://api.x.com';

const DROP_HEADERS = new Set([
  'host', 'connection', 'content-length', 'origin', 'referer', 'cookie',
  'accept-encoding', 'x-forwarded-for', 'x-forwarded-proto', 'x-forwarded-host',
  'cf-connecting-ip', 'cf-ipcountry', 'cf-ray', 'cf-visitor', 'x-twitter-cookie',
]);

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'access-control-allow-origin': '*',
    },
  });
}

function cookieValue(cookie, name) {
  const match = new RegExp('(?:^|;\\s*)' + name + '=([^;]+)').exec(cookie);
  return match?.[1]?.trim() || '';
}

// X 新接口把部分用户字段移出了 legacy；补齐旧字段供现有前端使用。
function shimLegacy(node, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 60) return;
  if (Array.isArray(node)) {
    for (const item of node) shimLegacy(item, depth + 1);
    return;
  }
  const core = node.core;
  const rid = node.rest_id;
  if (core && rid && (core.name !== undefined || core.screen_name !== undefined)) {
    node.legacy = node.legacy || {};
    const legacy = node.legacy;
    if (legacy.name === undefined) legacy.name = core.name;
    if (legacy.screen_name === undefined) legacy.screen_name = core.screen_name;
    if (legacy.id_str === undefined) legacy.id_str = String(rid);
    if (legacy.created_at === undefined) legacy.created_at = core.created_at;
    if (node.avatar && legacy.profile_image_url_https === undefined) {
      legacy.profile_image_url_https = node.avatar.image_url;
    }
    if (node.relationship_counts) {
      if (legacy.followers_count === undefined) legacy.followers_count = node.relationship_counts.followers;
      if (legacy.friends_count === undefined) legacy.friends_count = node.relationship_counts.following;
    }
    if (node.tweet_counts) {
      if (legacy.statuses_count === undefined) legacy.statuses_count = node.tweet_counts.tweets;
      if (legacy.media_count === undefined) legacy.media_count = node.tweet_counts.media_tweets;
    }
    if (node.profile_bio && legacy.description === undefined) legacy.description = node.profile_bio.description;
    if (node.verification && legacy.verified === undefined) legacy.verified = node.verification.verified;
    if (node.privacy && legacy.protected === undefined) legacy.protected = node.privacy.protected;
  }
  for (const key of Object.keys(node)) {
    if (key !== 'legacy') shimLegacy(node[key], depth + 1);
  }
}

export async function onRequest({ request }) {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'GET, POST, OPTIONS',
        'access-control-allow-headers': 'authorization, content-type, x-twitter-cookie, x-twitter-active-user, x-twitter-client-language',
        'access-control-max-age': '86400',
      },
    });
  }

  const cookie = request.headers.get('x-twitter-cookie')?.trim() || '';
  if (!cookie) {
    return jsonResponse({ code: 'MISSING_COOKIE', error: '缺少 x-twitter-cookie，请在前端填写 X Cookie。' }, 400);
  }
  const ct0 = cookieValue(cookie, 'ct0');
  const authToken = cookieValue(cookie, 'auth_token');
  if (!ct0 || !authToken) {
    return jsonResponse({
      code: 'INCOMPLETE_COOKIE',
      error: 'Cookie 必须同时包含 auth_token 和 ct0，且需来自已登录的 x.com。',
    }, 400);
  }

  const incomingUrl = new URL(request.url);
  const upstreamPath = incomingUrl.pathname.slice('/xapi'.length);
  const upstreamUrl = API_ORIGIN + upstreamPath + incomingUrl.search;
  const headers = new Headers();
  request.headers.forEach((value, key) => {
    if (!DROP_HEADERS.has(key.toLowerCase())) headers.set(key, value);
  });
  headers.set('cookie', cookie);
  headers.set('x-csrf-token', ct0);

  try {
    const upstream = await fetch(upstreamUrl, {
      method: request.method,
      headers,
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
      redirect: 'follow',
    });
    let text = await upstream.text();
    let parsedJson = false;
    try {
      const data = JSON.parse(text);
      shimLegacy(data);
      text = JSON.stringify(data);
      parsedJson = true;
    } catch {
      // 上游限流页或错误页不是 JSON，保留原状态与内容类型，方便前端诊断。
    }
    text = text
      .split('https://pbs.twimg.com').join('/m')
      .split('http://pbs.twimg.com').join('/m')
      .split('https://video.twimg.com').join('/v')
      .split('http://video.twimg.com').join('/v');

    const responseHeaders = new Headers(upstream.headers);
    for (const key of ['content-length', 'content-encoding', 'transfer-encoding', 'connection']) {
      responseHeaders.delete(key);
    }
    if (parsedJson) responseHeaders.set('content-type', 'application/json; charset=utf-8');
    responseHeaders.set('cache-control', 'no-store');
    responseHeaders.set('access-control-allow-origin', '*');
    return new Response(text, { status: upstream.status, headers: responseHeaders });
  } catch (error) {
    console.error('xapi upstream failed:', error instanceof Error ? error.message : String(error));
    return jsonResponse({ code: 'UPSTREAM_FETCH_FAILED', error: 'Cloudflare 无法连接 X API，请稍后重试。' }, 502);
  }
}
