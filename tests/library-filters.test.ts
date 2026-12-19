import { describe, it, expect } from 'vitest';
import { matchesFormatFilter } from '../src/renderer/stores/library-store';
import { getCoverUrl } from '../src/renderer/lib/utils';

describe('library filters and media URLs', () => {
  it('groups Kindle, Comic, and Text formats accurately', () => {
    expect(matchesFormatFilter('mobi', 'mobi')).toBe(true);
    expect(matchesFormatFilter('azw3', 'mobi')).toBe(true);
    expect(matchesFormatFilter('kf8', 'mobi')).toBe(true);
    expect(matchesFormatFilter('epub', 'mobi')).toBe(false);

    expect(matchesFormatFilter('cbz', 'cbz')).toBe(true);
    expect(matchesFormatFilter('cbr', 'cbz')).toBe(true);
    expect(matchesFormatFilter('pdf', 'cbz')).toBe(false);

    expect(matchesFormatFilter('markdown', 'markdown')).toBe(true);
    expect(matchesFormatFilter('txt', 'markdown')).toBe(true);
    expect(matchesFormatFilter('html', 'markdown')).toBe(true);
    expect(matchesFormatFilter('docx', 'markdown')).toBe(false);

    expect(matchesFormatFilter('pdf', 'all')).toBe(true);
  });

  it('builds safe pageturn-media URLs from Windows and POSIX paths', () => {
    expect(getCoverUrl(undefined)).toBeUndefined();
    expect(getCoverUrl('C:\\Users\\Alice\\AppData\\covers\\cover_123.jpg')).toBe(
      'pageturn-media://cover/cover_123.jpg'
    );
    expect(getCoverUrl('/home/user/.config/pageturn/covers/my cover #1.svg')).toBe(
      'pageturn-media://cover/my%20cover%20%231.svg'
    );
  });
});
