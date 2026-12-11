import { describe, expect, it } from 'vitest';
import {
  API_PERMISSION,
  SANDBOX_CSP,
  buildSandboxDocument,
  createToken,
  isAllowed,
  validateGuestMessage,
} from '../src/widgets/sandbox/protocol';

const token = 'a'.repeat(32);

describe('validateGuestMessage', () => {
  it('accepts a ready message with the right token', () => {
    const result = validateGuestMessage({ type: 'ready', token }, token);
    expect(result.ok).toBe(true);
  });

  it('rejects wrong or missing tokens', () => {
    expect(validateGuestMessage({ type: 'ready', token: 'b'.repeat(32) }, token)).toMatchObject({ ok: false, reason: 'token mismatch' });
    expect(validateGuestMessage({ type: 'ready' }, token)).toMatchObject({ ok: false });
    expect(validateGuestMessage({ type: 'ready', token: 'short' }, token)).toMatchObject({ ok: false });
  });

  it('rejects unknown methods and malformed args', () => {
    expect(validateGuestMessage({ type: 'api', token, id: 1, method: 'native.exec', args: [] }, token)).toMatchObject({
      ok: false,
      reason: 'unknown method',
    });
    expect(validateGuestMessage({ type: 'api', token, id: 1.5, method: 'time.now', args: [] }, token)).toMatchObject({ ok: false });
    expect(validateGuestMessage({ type: 'api', token, id: 2, method: 'time.now', args: 'no' }, token)).toMatchObject({ ok: false });
  });

  it('safely handles string payloads and oversized messages', () => {
    expect(validateGuestMessage(JSON.stringify({ type: 'ready', token }), token).ok).toBe(true);
    expect(validateGuestMessage('not json', token)).toMatchObject({ ok: false, reason: 'not JSON' });
    expect(validateGuestMessage('x'.repeat(70_000), token)).toMatchObject({ ok: false, reason: 'message too large' });
  });

  it('clamps resize heights and truncates logs', () => {
    const resize = validateGuestMessage({ type: 'resize', token, height: 9999 }, token);
    expect(resize.ok && resize.message.type === 'resize' && resize.message.height).toBe(1200);
    const error = validateGuestMessage({ type: 'error', token, message: 'x'.repeat(5000) }, token);
    expect(error.ok && error.message.type === 'error' && error.message.message.length).toBe(2000);
  });
});

describe('permission gate', () => {
  it('maps every method to a permission and blocks unapproved calls', () => {
    expect(API_PERMISSION['time.now']).toBeNull();
    expect(API_PERMISSION['network.fetch']).toBe('network:fetch');
    expect(isAllowed('system.getStats', ['tick'])).toBe(false);
    expect(isAllowed('system.getStats', ['system:read'])).toBe(true);
    expect(isAllowed('time.now', [])).toBe(true);
    expect(isAllowed('storage.set', [])).toBe(false);
  });
});

describe('buildSandboxDocument', () => {
  const doc = buildSandboxDocument('<p>hello</p>', token, ['tick', 'system:read']);

  it('injects a strict CSP and no same-origin allowance', () => {
    expect(doc).toContain(SANDBOX_CSP);
    expect(SANDBOX_CSP).toContain("default-src 'none'");
    expect(SANDBOX_CSP).toContain("connect-src 'none'");
    expect(doc).not.toContain('allow-same-origin');
  });

  it('exposes only the launcher API, never the native bridge', () => {
    expect(doc).toContain('window.launcher');
    expect(doc).toContain('getSystemStats');
    expect(doc).not.toContain('LauncherNative');
    expect(doc).not.toContain('__auroraBridge');
    expect(doc).not.toContain('localStorage');
  });

  it('embeds the token and permissions and escapes the user body verbatim', () => {
    expect(doc).toContain(token);
    expect(doc).toContain('["tick","system:read"]');
    expect(doc).toContain('<p>hello</p>');
  });

  it('will not let the token be broken out of by quotes in user HTML', () => {
    const hostile = buildSandboxDocument('<script>parent.postMessage({type:"api"}, "*")</script>', token, []);
    expect(hostile).toContain('parent.postMessage');
    // The token is JSON-encoded, so it cannot terminate the injected string.
    expect(hostile).toContain(`var TOKEN = ${JSON.stringify(token)};`);
  });
});

describe('createToken', () => {
  it('creates unique 32-character hex tokens', () => {
    const tokens = new Set(Array.from({ length: 20 }, () => createToken()));
    expect(tokens.size).toBe(20);
    for (const value of tokens) expect(value).toMatch(/^[0-9a-f]{32}$/);
  });
});
