import { reactConfig } from '@friend-live/config/vite/react.js';
import { fileURLToPath } from 'node:url';

export default reactConfig({
  port: 5174,
  name: 'studio',
  src: fileURLToPath(new URL('./src', import.meta.url)),
});
