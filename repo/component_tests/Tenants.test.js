import { describe, it, expect, beforeEach } from 'vitest';
import { render } from '@testing-library/svelte';
import { signIn, signOut } from '../src/layers/application-services/auth-service.js';
import { clearAll } from '../src/layers/persistence-adapters/indexeddb-adapter.js';
import Tenants from '../src/layers/ui/pages/Tenants.svelte';

describe('Tenants page', () => {
  beforeEach(async () => {
    signOut();
    await clearAll();
  });

  it('renders the Tenants heading', async () => {
    await signIn('admin', 'admin123');
    render(Tenants);
    expect(document.body.innerHTML).toContain('Tenants');
  });

  it('renders without throwing for admin', async () => {
    await signIn('admin', 'admin123');
    expect(() => render(Tenants)).not.toThrow();
  });

  it('renders without throwing for auditor', async () => {
    await signIn('auditor', 'audit123');
    expect(() => render(Tenants)).not.toThrow();
  });

  it('shows search input', async () => {
    await signIn('admin', 'admin123');
    render(Tenants);
    expect(document.body.innerHTML).toContain('Search tenants');
  });

  it('shows Reset to Seed button for admin (settings:manage)', async () => {
    await signIn('admin', 'admin123');
    render(Tenants);
    await new Promise((r) => setTimeout(r, 300));
    expect(document.body.innerHTML).toContain('Reset to Seed');
  });

  it('does not show Reset to Seed for coach (no settings:manage)', async () => {
    await signIn('coach', 'coach123');
    render(Tenants);
    await new Promise((r) => setTimeout(r, 300));
    expect(document.body.innerHTML).not.toContain('Reset to Seed');
  });

  it('does not show Reset to Seed for auditor (no settings:manage)', async () => {
    await signIn('auditor', 'audit123');
    render(Tenants);
    await new Promise((r) => setTimeout(r, 300));
    expect(document.body.innerHTML).not.toContain('Reset to Seed');
  });

  it('shows tenant cards after load for admin', async () => {
    await signIn('admin', 'admin123');
    render(Tenants);
    await new Promise((r) => setTimeout(r, 300));
    // Tenant cards are rendered with tenant name in a <strong> tag
    expect(document.body.innerHTML).toContain('tenant-card');
  });

  it('shows Deactivate/Activate button for admin (canManage)', async () => {
    await signIn('admin', 'admin123');
    render(Tenants);
    await new Promise((r) => setTimeout(r, 300));
    // Admin sees toggle buttons for each tenant
    const html = document.body.innerHTML;
    expect(html.includes('Deactivate') || html.includes('Activate')).toBe(true);
  });

  it('does not show Deactivate/Activate buttons for auditor', async () => {
    await signIn('auditor', 'audit123');
    render(Tenants);
    await new Promise((r) => setTimeout(r, 300));
    expect(document.body.innerHTML).not.toContain('Deactivate');
    expect(document.body.innerHTML).not.toContain('>Activate<');
  });

  it('shows tenant-meta info (locale, user count) after load', async () => {
    await signIn('admin', 'admin123');
    render(Tenants);
    await new Promise((r) => setTimeout(r, 300));
    // meta section shows user count with "user(s)" text
    expect(document.body.innerHTML).toContain('user(s)');
  });
});
