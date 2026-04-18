import { describe, it, expect, beforeEach } from 'vitest';
import { render } from '@testing-library/svelte';
import { signIn, signOut } from '../src/layers/application-services/auth-service.js';
import { clearAll } from '../src/layers/persistence-adapters/indexeddb-adapter.js';
import BusinessConfig from '../src/layers/ui/pages/BusinessConfig.svelte';

describe('BusinessConfig page', () => {
  beforeEach(async () => {
    signOut();
    await clearAll();
  });

  it('renders the Business Configuration heading', async () => {
    await signIn('admin', 'admin123');
    render(BusinessConfig);
    expect(document.body.innerHTML).toContain('Business Configuration');
  });

  it('renders without throwing for admin', async () => {
    await signIn('admin', 'admin123');
    expect(() => render(BusinessConfig)).not.toThrow();
  });

  it('renders without throwing for auditor', async () => {
    await signIn('auditor', 'audit123');
    expect(() => render(BusinessConfig)).not.toThrow();
  });

  it('shows loading state initially', async () => {
    await signIn('admin', 'admin123');
    render(BusinessConfig);
    expect(document.body.innerHTML).toContain('Loading business configuration');
  });

  it('shows Rate Plans tab after data loads', async () => {
    await signIn('admin', 'admin123');
    render(BusinessConfig);
    await new Promise((r) => setTimeout(r, 300));
    expect(document.body.innerHTML).toContain('Rate Plans');
  });

  it('shows Tax &amp; Fees tab after data loads', async () => {
    await signIn('admin', 'admin123');
    render(BusinessConfig);
    await new Promise((r) => setTimeout(r, 300));
    expect(document.body.innerHTML).toContain('Tax');
  });

  it('shows Payment Methods tab after data loads', async () => {
    await signIn('admin', 'admin123');
    render(BusinessConfig);
    await new Promise((r) => setTimeout(r, 300));
    expect(document.body.innerHTML).toContain('Payment Methods');
  });

  it('shows Import Update tab for admin (compliance:manage)', async () => {
    await signIn('admin', 'admin123');
    render(BusinessConfig);
    await new Promise((r) => setTimeout(r, 300));
    expect(document.body.innerHTML).toContain('Import Update');
  });

  it('does not show Import Update tab for coach (no compliance:manage)', async () => {
    await signIn('coach', 'coach123');
    render(BusinessConfig);
    await new Promise((r) => setTimeout(r, 300));
    expect(document.body.innerHTML).not.toContain('Import Update');
  });

  it('does not show Import Update tab for auditor (no compliance:manage)', async () => {
    await signIn('auditor', 'audit123');
    render(BusinessConfig);
    await new Promise((r) => setTimeout(r, 300));
    expect(document.body.innerHTML).not.toContain('Import Update');
  });

  it('shows Active Rate Plans section content after load', async () => {
    await signIn('admin', 'admin123');
    render(BusinessConfig);
    await new Promise((r) => setTimeout(r, 300));
    expect(document.body.innerHTML).toContain('Active Rate Plans');
  });

  it('shows rate plan table headers after load', async () => {
    await signIn('admin', 'admin123');
    render(BusinessConfig);
    await new Promise((r) => setTimeout(r, 300));
    // Rate Plans tab is active by default; table headers are visible
    expect(document.body.innerHTML).toContain('Billing');
    expect(document.body.innerHTML).toContain('Features');
  });

  it('shows table column headers (ID, Name, Price) for Rate Plans after load', async () => {
    await signIn('admin', 'admin123');
    render(BusinessConfig);
    await new Promise((r) => setTimeout(r, 300));
    // Rate Plans is the default active tab; column headers must be present
    expect(document.body.innerHTML).toContain('>ID<');
    expect(document.body.innerHTML).toContain('>Name<');
    expect(document.body.innerHTML).toContain('>Price<');
  });
});
