import { describe, expect, it } from 'vitest';
import './helpers.js';
import { cleanEvent, cleanPageview } from '../../src/analytics.js';

describe('analytics', () => {
  it('sends only known events with known values', () => {
    expect(cleanEvent('strip_saved', { layout: 'strip3', theme: 'cherry' })).toEqual({ name: 'strip_saved', data: { layout: 'strip3', theme: 'cherry' } });
    expect(cleanEvent('animation_exported', { format: 'gif' })).toEqual({ name: 'animation_exported', data: { format: 'gif' } });
    expect(cleanEvent('something_else', { layout: 'strip3' })).toBeNull();
  });

  it('drops captions, ids and anything else that is not on the list', () => {
    const event = cleanEvent('strip_saved', {
      layout: 'strip3', theme: 'my secret caption', caption: 'hello', boothId: 'abc123', photo: new Blob(['x']), format: 'gif',
    });
    expect(event).toEqual({ name: 'strip_saved', data: { layout: 'strip3' } });
    expect(cleanEvent('shared_booth_joined', { id: 'abc', layout: 'strip3' })).toEqual({ name: 'shared_booth_joined', data: {} });
    expect(cleanEvent('theme_chosen', { theme: { toString: () => 'cherry' } })).toEqual({ name: 'theme_chosen', data: {} });
  });

  it('strips the query and fragment from page views', () => {
    const origin = 'https://cherry-booth.vercel.app';
    expect(cleanPageview({ type: 'pageview', url: `${origin}/?booth=SECRET#booth=SECRET` }, origin))
      .toEqual({ type: 'pageview', url: `${origin}/` });
    expect(cleanPageview({ type: 'pageview', url: 'not a url at all ::' }, origin).url.startsWith(origin)).toBe(true);
    expect(cleanPageview(null, origin)).toBeNull();
  });
});
