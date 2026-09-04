import type { UserConfig } from 'vite';

export interface ReactConfigOptions {
  port?: number;
  name?: string;
  src?: string;
}

export function reactConfig(options?: ReactConfigOptions): UserConfig;
