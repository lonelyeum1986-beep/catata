import { describe, expect, it } from 'vitest';
import { hashPin, normalizeNoteHtml, sanitizeNoteHtml, verifyPin } from '../security';

describe('PIN hashing', () => {
  it('stores a salted hash, never the plain PIN', async () => {
    const stored = await hashPin('1234');
    expect(stored).toMatch(/^pbkdf2\$\d+\$[0-9a-f]+\$[0-9a-f]+$/);
    expect(stored).not.toContain('1234');
  });

  it('verifies the right PIN and rejects others', async () => {
    const stored = await hashPin('9876');
    await expect(verifyPin('9876', stored)).resolves.toBe(true);
    await expect(verifyPin('0000', stored)).resolves.toBe(false);
    await expect(verifyPin('9876', 'not-a-hash')).resolves.toBe(false);
  });

  it('uses a fresh salt each time', async () => {
    const [a, b] = await Promise.all([hashPin('1234'), hashPin('1234')]);
    expect(a).not.toBe(b);
  });
});

describe('note HTML sanitization', () => {
  it('strips scripts and event handlers', () => {
    const dirty =
      '<b>ok</b><script>alert(1)</script><img src=x onerror=alert(2)><div onclick="x()">hi</div>';
    const clean = sanitizeNoteHtml(dirty);
    expect(clean).toContain('<b>ok</b>');
    expect(clean).not.toContain('script');
    expect(clean).not.toContain('onerror');
    expect(clean).not.toContain('onclick');
    expect(clean).not.toContain('<img');
  });

  it('escapes plain text and converts newlines', () => {
    expect(normalizeNoteHtml('a < b & c\nnext')).toBe('a &lt; b &amp; c<br>next');
  });

  it('sanitizes HTML bodies on normalize', () => {
    expect(normalizeNoteHtml('<i>x</i><a href="javascript:alert(1)">y</a>')).not.toContain(
      'javascript:'
    );
  });
});
