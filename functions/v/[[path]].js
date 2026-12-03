import { createMediaHandler } from '../_lib/media.js';

export const onRequest = createMediaHandler('https://video.twimg.com', '/v');
