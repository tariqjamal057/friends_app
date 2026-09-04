import { reactConfig } from '@friend-live/config/vite/react.js';
import { fileURLToPath } from 'node:url';

export default reactConfig({
  port: 5173,
  name: 'web',
  src: fileURLToPath(new URL('./src', import.meta.url)),
});
