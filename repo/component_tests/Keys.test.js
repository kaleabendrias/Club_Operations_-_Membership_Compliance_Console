import { describe, it, expect, beforeEach } from 'vitest';
import { render } from '@testing-library/svelte';
import { signIn, signOut } from '../src/layers/application-services/auth-service.js';
import { clearAll } from '../src/layers/persistence-adapters/indexeddb-adapter.js';
import Keys from '../src/layers/ui/pages/Keys.svelte';

describe('Keys page', () => {
  beforeEach(async () => {
    signOut();
    await clearAll();
  });

  it('renders the Signing Keys heading', async () => {
    await signIn('admin', 'admin123');
    render(Keys);
    expect(document.body.innerHTML).toContain('Signing Keys');
  });

  it('renders without throwing for admin', async () => {
    await signIn('admin', 'admin123');
    expect(() => render(Keys)).not.toThrow();
  });

  it('renders without throwing for coach (permission denied)', async () => {
    await signIn('coach', 'coach123');
    expect(() => render(Keys)).not.toThrow();
  });

  it('renders without throwing for auditor (permission denied)', async () => {
    await signIn('auditor', 'audit123');
    expect(() => render(Keys)).not.toThrow();
  });

  it('shows permission denied message for coach (no compliance:manage)', async () => {
    await signIn('coach', 'coach123');
    render(Keys);
    expect(document.body.innerHTML).toContain('do not have permission');
  });

  it('shows permission denied message for auditor (no compliance:manage)', async () => {
    await signIn('auditor', 'audit123');
    render(Keys);
    expect(document.body.innerHTML).toContain('do not have permission');
  });

  it('shows permission denied for front desk (no compliance:manage)', async () => {
    await signIn('frontdesk', 'desk123');
    render(Keys);
    expect(document.body.innerHTML).toContain('do not have permission');
  });

  it('does not show permission denied message for admin', async () => {
    await signIn('admin', 'admin123');
    render(Keys);
    expect(document.body.innerHTML).not.toContain('do not have permission');
  });

  it('shows key description text for admin', async () => {
    await signIn('admin', 'admin123');
    render(Keys);
    expect(document.body.innerHTML).toContain('Bundled local signing keys');
  });

  it('shows key-list container for admin', async () => {
    await signIn('admin', 'admin123');
    render(Keys);
    expect(document.body.innerHTML).toContain('key-list');
  });

  it('shows key toggle buttons (▸ collapsed) for admin', async () => {
    await signIn('admin', 'admin123');
    render(Keys);
    // Each key starts collapsed showing ▸
    expect(document.body.innerHTML).toContain('▸');
  });
});
