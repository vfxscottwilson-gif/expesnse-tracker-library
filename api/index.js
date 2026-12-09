import { handle } from '../lib/app.js';

export const config = { maxDuration: 30 };

export default {
  fetch(request) {
    return handle(request);
  },
};
