/**
 * Test helper: sign a config object with HMAC-SHA256 for test assertions.
 */
import { signConfig, parseSigningSecret } from '../src/layers/persistence-adapters/signature-adapter.js';
import { loadChannelKey } from '../src/layers/persistence-adapters/seed-loader.js';

export async function signAppConfig(configObj) {
  const keyFile = loadChannelKey('app-config');
  const secret = parseSigningSecret(keyFile);
  const signature = await signConfig(configObj, secret);
  return { ...configObj, signature };
}

export async function signBusinessConfig(configObj) {
  const keyFile = loadChannelKey('business-config');
  const secret = parseSigningSecret(keyFile);
  const signature = await signConfig(configObj, secret);
  return { ...configObj, signature };
}
