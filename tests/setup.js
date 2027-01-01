// Shared test setup. Component tests opt into jsdom with a file comment;
// everything here must also work in the plain Node environment.
import { afterEach } from 'vitest';

afterEach(() => {
  try {
    globalThis.localStorage?.clear();
  } catch {
    // no storage in this environment
  }
});
