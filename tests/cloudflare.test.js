import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { onRequest as xapi } from '../functions/xapi/[[path]].js';
import { onRequest as imageProxy } from '../functions/m/[[path]].js';

const SITE = 'https://downloader.example';
const VALID_COOKIE = 'auth_token=secret-token; ct0=csrf-token; twid=u%3D123';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Cloudflare Pages /xapi Function', () => {
  test('缺少 Cookie 时返回 JSON 错误，不回退到 index.html', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const response = await xapi({
      request: new Request(SITE + '/xapi/graphql/hash/Bookmarks'),
    });
    expect(response.status).toBe(400);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect((await response.json()).code).toBe('MISSING_COOKIE');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('Cookie 不完整时明确提示 auth_token 与 ct0', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const response = await xapi({
      request: new Request(SITE + '/xapi/graphql/hash/Bookmarks', {
        headers: { 'x-twitter-cookie': 'auth_token=only-token' },
      }),
    });
    expect(response.status).toBe(400);
    expect((await response.json()).code).toBe('INCOMPLETE_COOKIE');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('转发 Bookmarks 时还原 Cookie、派生 CSRF，并改写媒体地址', async () => {
    let upstreamUrl = '';
    let upstreamInit;
    const fetchMock = vi.fn(async (url, init) => {
      upstreamUrl = url;
      upstreamInit = init;
      return new Response(JSON.stringify({
        data: {
          user: {
            result: {
              rest_id: '42',
              core: { name: 'Alice', screen_name: 'alice' },
              avatar: { image_url: 'https://pbs.twimg.com/profile.jpg' },
            },
          },
        },
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    });
    vi.stubGlobal('fetch', fetchMock);

    const response = await xapi({
      request: new Request(SITE + '/xapi/graphql/hash/Bookmarks?variables=%7B%7D', {
        headers: {
          authorization: 'Bearer public-token',
          'x-twitter-cookie': VALID_COOKIE,
          cookie: 'site-cookie=1',
          origin: SITE,
        },
      }),
    });

    expect(response.status).toBe(200);
    expect(upstreamUrl).toBe('https://api.x.com/graphql/hash/Bookmarks?variables=%7B%7D');
    expect(upstreamInit.headers.get('cookie')).toBe(VALID_COOKIE);
    expect(upstreamInit.headers.get('x-csrf-token')).toBe('csrf-token');
    expect(upstreamInit.headers.get('authorization')).toBe('Bearer public-token');
    expect(upstreamInit.headers.get('x-twitter-cookie')).toBeNull();
    expect(upstreamInit.headers.get('origin')).toBeNull();
    const body = await response.json();
    expect(body.data.user.result.legacy.name).toBe('Alice');
    expect(body.data.user.result.legacy.profile_image_url_https).toBe('/m/profile.jpg');
  });

  test('上游网络失败返回 502 JSON', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('network down'); }));
    const response = await xapi({
      request: new Request(SITE + '/xapi/graphql/hash/Bookmarks', {
        headers: { 'x-twitter-cookie': VALID_COOKIE },
      }),
    });
    expect(response.status).toBe(502);
    expect((await response.json()).code).toBe('UPSTREAM_FETCH_FAILED');
  });
});

describe('Service Worker proxy bypass', () => {
  test('同源 X API 与媒体请求不进入 SW 缓存', () => {
    const listeners = {};
    const self = {
      location: { origin: SITE },
      addEventListener(type, handler) { listeners[type] = handler; },
    };
    vm.runInNewContext(
      readFileSync(new URL('../sw.js', import.meta.url), 'utf8'),
      { self, URL, Request, Response, console }
    );
    for (const path of ['/xapi/graphql/hash/Bookmarks', '/m/media/a.jpg', '/v/ext/a.mp4']) {
      const respondWith = vi.fn();
      listeners.fetch({ request: new Request(SITE + path), respondWith });
      expect(respondWith).not.toHaveBeenCalled();
    }
  });
});

describe('Cloudflare Pages media Functions', () => {
  test('图片代理保留路径和 Range，但不转发站点 Cookie', async () => {
    let upstreamUrl = '';
    let upstreamInit;
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      upstreamUrl = url;
      upstreamInit = init;
      return new Response('partial-image', {
        status: 206,
        headers: { 'content-range': 'bytes 0-6/13', 'accept-ranges': 'bytes' },
      });
    }));

    const response = await imageProxy({
      request: new Request(SITE + '/m/media/test.jpg?format=jpg', {
        headers: { range: 'bytes=0-6', cookie: 'private=1' },
      }),
    });
    expect(upstreamUrl).toBe('https://pbs.twimg.com/media/test.jpg?format=jpg');
    expect(upstreamInit.headers.get('range')).toBe('bytes=0-6');
    expect(upstreamInit.headers.get('cookie')).toBeNull();
    expect(response.status).toBe(206);
    expect(response.headers.get('content-range')).toBe('bytes 0-6/13');
    expect(await response.text()).toBe('partial-image');
  });
});
