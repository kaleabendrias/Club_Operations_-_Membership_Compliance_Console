import { describe, it, expect, beforeEach } from 'vitest';
import { render } from '@testing-library/svelte';
import { signIn, signOut } from '../src/layers/application-services/auth-service.js';
import NavRail from '../src/layers/ui/components/NavRail.svelte';

function renderNavRail() {
  return render(NavRail, { props: { onSignOut: () => {} } });
}

describe('NavRail', () => {
  beforeEach(() => { signOut(); });

  it('renders brand name', async () => {
    await signIn('admin', 'admin123');
    renderNavRail();
    expect(document.body.innerHTML).toContain('LSpa');
  });

  it('renders sign-out button label', async () => {
    await signIn('admin', 'admin123');
    renderNavRail();
    expect(document.body.innerHTML).toContain('Sign Out');
  });

  it('admin sees all navigation links', async () => {
    await signIn('admin', 'admin123');
    renderNavRail();
    const html = document.body.innerHTML;
    expect(html).toContain('Dashboard');
    expect(html).toContain('Members');
    expect(html).toContain('Analytics');
    expect(html).toContain('Compliance');
    expect(html).toContain('Tenants');
    expect(html).toContain('Settings');
  });

  it('coach sees only permitted navigation links', async () => {
    await signIn('coach', 'coach123');
    renderNavRail();
    const html = document.body.innerHTML;
    expect(html).toContain('Dashboard');
    expect(html).toContain('Members');
    expect(html).not.toContain('Analytics');
    expect(html).not.toContain('Compliance');
    expect(html).not.toContain('Tenants');
    expect(html).not.toContain('Settings');
  });

  it('front desk sees members and operations but not analytics', async () => {
    await signIn('frontdesk', 'desk123');
    renderNavRail();
    const html = document.body.innerHTML;
    expect(html).toContain('Members');
    expect(html).toContain('Operations');
    expect(html).not.toContain('Analytics');
  });

  it('renders no sign-out section when not signed in', () => {
    renderNavRail();
    expect(document.body.innerHTML).not.toContain('Sign Out');
  });
});
