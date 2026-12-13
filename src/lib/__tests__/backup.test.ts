import { describe, expect, it } from 'vitest';
import { parseBackup, settingsForExport } from '../backup';

describe('settingsForExport', () => {
  it('never exports the PIN, plain or hashed', () => {
    const exported = settingsForExport([
      { key: 'ownerName', value: 'Test' },
      { key: 'ownerPin', value: '1234' },
      { key: 'ownerPinHash', value: 'pbkdf2$1$aa$bb' },
      { key: 'unknownKey', value: 'x' },
    ]);
    expect(exported).toEqual([{ key: 'ownerName', value: 'Test' }]);
  });
});

describe('parseBackup', () => {
  const valid = {
    app: 'Catata Pocket Notebook',
    exportedAt: '2026-12-13T00:00:00.000Z',
    notes: [
      {
        id: 1,
        title: 'Hello',
        body: '<b>bold</b><script>alert(1)</script>',
        category: 'Personal',
        tags: ['a'],
        surface: 'ruled',
        pinned: true,
        favorite: false,
        archived: false,
        images: ['data:image/png;base64,iVBORw0KGgo=', 'https://evil.example/x.png'],
        updatedAt: 123,
      },
      { id: 1, title: 'Duplicate id', body: 'text', category: 'Work', updatedAt: 124 },
    ],
    tasks: [{ id: 1, text: 'Task', done: false, dayKey: 'today', priority: 'high' }],
    categories: [
      { id: 1, name: 'Personal', color: '#B87561' },
      { id: 2, name: 'Personal', color: 'not-a-color' },
    ],
    settings: [
      { key: 'ownerName', value: 'Test' },
      { key: 'ownerPin', value: '1234' },
      { key: 'ownerPinHash', value: 'pbkdf2$1$aa$bb' },
    ],
  };

  it('validates, sanitizes, and strips PIN settings', () => {
    const parsed = parseBackup(JSON.stringify(valid));
    expect(parsed.notes).toHaveLength(2);
    expect(parsed.notes[0].body).not.toContain('script');
    expect(parsed.notes[0].images).toHaveLength(1);
    expect(parsed.notes[1].id).toBeUndefined();
    expect(parsed.categories).toHaveLength(1);
    expect(parsed.settings).toEqual([{ key: 'ownerName', value: 'Test' }]);
  });

  it('rejects malformed backups', () => {
    expect(() => parseBackup('not json')).toThrow();
    expect(() => parseBackup('{"notes":{},"tasks":[]}')).toThrow();
    expect(() =>
      parseBackup(JSON.stringify({ notes: [{ title: 42 }], tasks: [] }))
    ).toThrow();
    expect(() =>
      parseBackup(
        JSON.stringify({
          notes: [],
          tasks: [{ text: 'x', dayKey: 'next-week' }],
        })
      )
    ).toThrow();
  });
});
