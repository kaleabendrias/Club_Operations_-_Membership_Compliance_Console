import { describe, it, expect, beforeEach } from 'vitest';
import { render } from '@testing-library/svelte';
import { signIn, signOut } from '../src/layers/application-services/auth-service.js';
import { clearAll } from '../src/layers/persistence-adapters/indexeddb-adapter.js';
import Dashboard from '../src/layers/ui/pages/Dashboard.svelte';

describe('Dashboard page', () => {
  beforeEach(async () => {
    signOut();
    await clearAll();
  });

  it('renders the Dashboard heading', async () => {
    await signIn('admin', 'admin123');
    render(Dashboard);
    expect(document.body.innerHTML).toContain('Dashboard');
  });

  it('shows session bar with role when signed in', async () => {
    await signIn('admin', 'admin123');
    render(Dashboard);
    expect(document.body.innerHTML).toContain('Administrator');
  });

  it('shows tenant in session bar', async () => {
    await signIn('admin', 'admin123');
    render(Dashboard);
    expect(document.body.innerHTML).toContain('tenant-a');
  });

  it('shows loading state before data resolves', async () => {
    await signIn('admin', 'admin123');
    render(Dashboard);
    // loading=true is the initial state; the text appears synchronously
    expect(document.body.innerHTML).toContain('Loading dashboard data');
  });

  it('shows Your Permissions section after load', async () => {
    await signIn('admin', 'admin123');
    render(Dashboard);
    await new Promise((r) => setTimeout(r, 200));
    expect(document.body.innerHTML).toContain('Your Permissions');
  });

  it('shows Visible Members card after data loads', async () => {
    await signIn('admin', 'admin123');
    render(Dashboard);
    await new Promise((r) => setTimeout(r, 200));
    expect(document.body.innerHTML).toContain('Visible Members');
  });

  it('renders without throwing when signed in as coach', async () => {
    await signIn('coach', 'coach123');
    expect(() => render(Dashboard)).not.toThrow();
  });

  it('shows admin permissions list for admin role', async () => {
    await signIn('admin', 'admin123');
    render(Dashboard);
    await new Promise((r) => setTimeout(r, 200));
    expect(document.body.innerHTML).toContain('member:read');
  });
});
