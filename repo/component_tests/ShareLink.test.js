import { describe, it, expect, beforeEach } from 'vitest';
import { render } from '@testing-library/svelte';
import { signOut } from '../src/layers/application-services/auth-service.js';
import { clearAll } from '../src/layers/persistence-adapters/indexeddb-adapter.js';
import ShareLink from '../src/layers/ui/pages/ShareLink.svelte';

describe('ShareLink page', () => {
  beforeEach(async () => {
    // ShareLink is public — no session required. Reset state only.
    signOut();
    await clearAll();
  });

  it('renders the Shared Document heading', () => {
    render(ShareLink);
    expect(document.body.innerHTML).toContain('Shared Document');
  });

  it('renders without throwing (no session needed)', () => {
    expect(() => render(ShareLink)).not.toThrow();
  });

  it('shows loading state immediately on render', () => {
    render(ShareLink);
    // Component enters loading=true synchronously before the async resolve()
    expect(document.body.innerHTML).toContain('Resolving share link');
  });

  it('shows error state after resolve with no valid token', async () => {
    // window.location.hash is empty in jsdom → token = '' → resolveShareLink('') errors
    render(ShareLink);
    await new Promise((r) => setTimeout(r, 300));
    // The error-card or expiry note should be visible
    const html = document.body.innerHTML;
    expect(html.includes('expired') || html.includes('error') || html.includes('deactivated')).toBe(true);
  });

  it('shows the expiry/limit hint text in error state', async () => {
    render(ShareLink);
    await new Promise((r) => setTimeout(r, 300));
    expect(document.body.innerHTML).toContain('open limit');
  });

  it('does not show document metadata in error state', async () => {
    render(ShareLink);
    await new Promise((r) => setTimeout(r, 300));
    // doc-card is only present when docMeta is set; error state should not have it
    expect(document.body.innerHTML).not.toContain('doc-card');
  });

  it('shows warning icon in error state', async () => {
    render(ShareLink);
    await new Promise((r) => setTimeout(r, 300));
    // ⚠ character rendered in the error-card
    expect(document.body.innerHTML).toContain('⚠');
  });
});
