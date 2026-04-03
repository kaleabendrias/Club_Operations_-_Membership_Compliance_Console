import { describe, it, expect, beforeEach } from 'vitest';
import { getPref, setPref, removePref, clearPrefs } from '../../src/layers/application-services/preferences-service.js';

describe('preferences-service', () => {
  beforeEach(() => { localStorage.clear(); });

  it('getPref returns default when not set', () => {
    expect(getPref('missing')).toBeNull();
    expect(getPref('missing', 'fallback')).toBe('fallback');
  });

  it('setPref + getPref round-trips', () => {
    setPref('theme', 'dark');
    expect(getPref('theme')).toBe('dark');
  });

  it('setPref overwrites existing value', () => {
    setPref('tab', 'a');
    setPref('tab', 'b');
    expect(getPref('tab')).toBe('b');
  });

  it('removePref removes a single key', () => {
    setPref('x', 1);
    setPref('y', 2);
    removePref('x');
    expect(getPref('x')).toBeNull();
    expect(getPref('y')).toBe(2);
  });

  it('clearPrefs removes all preferences', () => {
    setPref('a', 1);
    setPref('b', 2);
    clearPrefs();
    expect(getPref('a')).toBeNull();
    expect(getPref('b')).toBeNull();
  });

  it('handles complex values', () => {
    setPref('filters', { tier: 'Plus', active: true });
    expect(getPref('filters')).toEqual({ tier: 'Plus', active: true });
  });
});
