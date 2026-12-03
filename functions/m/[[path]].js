import { createMediaHandler } from '../_lib/media.js';

export const onRequest = createMediaHandler('https://pbs.twimg.com', '/m');
