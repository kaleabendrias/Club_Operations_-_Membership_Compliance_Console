import { describe, it, expect, beforeEach } from 'vitest';
import { render } from '@testing-library/svelte';
import { signIn, signOut } from '../src/layers/application-services/auth-service.js';
import { clearAll } from '../src/layers/persistence-adapters/indexeddb-adapter.js';
import Settings from '../src/layers/ui/pages/Settings.svelte';

describe('Settings page', () => {
  beforeEach(async () => {
    signOut();
    await clearAll();
  });

  it('renders the Settings heading', async () => {
    await signIn('admin', 'admin123');
    render(Settings);
    expect(document.body.innerHTML).toContain('Settings');
  });

  it('renders without throwing for admin', async () => {
    await signIn('admin', 'admin123');
    expect(() => render(Settings)).not.toThrow();
  });

  it('shows Current Session section', async () => {
    await signIn('admin', 'admin123');
    render(Settings);
    expect(document.body.innerHTML).toContain('Current Session');
  });

  it('shows signed-in user name in session section', async () => {
    await signIn('admin', 'admin123');
    render(Settings);
    // Admin user's display name
    expect(document.body.innerHTML).toContain('Administrator');
  });

  it('shows tenant code in session section', async () => {
    await signIn('admin', 'admin123');
    render(Settings);
    expect(document.body.innerHTML).toContain('tenant-a');
  });

  it('shows Storage section for admin (settings:manage)', async () => {
    await signIn('admin', 'admin123');
    render(Settings);
    await new Promise((r) => setTimeout(r, 200));
    expect(document.body.innerHTML).toContain('Storage');
  });

  it('shows Clear All Storage button for admin', async () => {
    await signIn('admin', 'admin123');
    render(Settings);
    await new Promise((r) => setTimeout(r, 200));
    expect(document.body.innerHTML).toContain('Clear All Storage');
  });

  it('does not show Clear All Storage for coach (no settings:manage)', async () => {
    await signIn('coach', 'coach123');
    render(Settings);
    await new Promise((r) => setTimeout(r, 200));
    expect(document.body.innerHTML).not.toContain('Clear All Storage');
  });

  it('does not show Clear All Storage for auditor (no settings:manage)', async () => {
    await signIn('auditor', 'audit123');
    render(Settings);
    await new Promise((r) => setTimeout(r, 200));
    expect(document.body.innerHTML).not.toContain('Clear All Storage');
  });

  it('shows storage key list for admin after load', async () => {
    await signIn('admin', 'admin123');
    render(Settings);
    await new Promise((r) => setTimeout(r, 200));
    // Should show entity store keys (members, events, etc.)
    expect(document.body.innerHTML).toContain('members');
  });
});
