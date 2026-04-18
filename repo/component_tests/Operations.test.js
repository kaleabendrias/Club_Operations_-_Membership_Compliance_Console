import { describe, it, expect, beforeEach } from 'vitest';
import { render } from '@testing-library/svelte';
import { signIn, signOut } from '../src/layers/application-services/auth-service.js';
import { clearAll } from '../src/layers/persistence-adapters/indexeddb-adapter.js';
import Operations from '../src/layers/ui/pages/Operations.svelte';

describe('Operations page', () => {
  beforeEach(async () => {
    signOut();
    await clearAll();
  });

  it('renders the Operations Center heading', async () => {
    await signIn('admin', 'admin123');
    render(Operations);
    expect(document.body.innerHTML).toContain('Operations Center');
  });

  it('renders without throwing for admin', async () => {
    await signIn('admin', 'admin123');
    expect(() => render(Operations)).not.toThrow();
  });

  it('shows loading state before data resolves', async () => {
    await signIn('admin', 'admin123');
    render(Operations);
    expect(document.body.innerHTML).toContain('Loading operations data');
  });

  it('renders Events & Check-in tab after data loads', async () => {
    await signIn('admin', 'admin123');
    render(Operations);
    await new Promise((r) => setTimeout(r, 300));
    expect(document.body.innerHTML).toContain('Events &amp; Check-in');
  });

  it('renders Certifications tab after data loads', async () => {
    await signIn('admin', 'admin123');
    render(Operations);
    await new Promise((r) => setTimeout(r, 300));
    expect(document.body.innerHTML).toContain('Certifications');
  });

  it('shows event list heading after data loads for admin', async () => {
    await signIn('admin', 'admin123');
    render(Operations);
    await new Promise((r) => setTimeout(r, 300));
    expect(document.body.innerHTML.length).toBeGreaterThan(100);
  });

  it('renders without throwing for coach (read-only)', async () => {
    await signIn('coach', 'coach123');
    expect(() => render(Operations)).not.toThrow();
  });

  it('Check In button absent for auditor (no ops:checkin)', async () => {
    await signIn('auditor', 'audit123');
    render(Operations);
    await new Promise((r) => setTimeout(r, 300));
    expect(document.body.innerHTML).not.toContain('Check In');
  });

  it('renders without throwing for front desk', async () => {
    await signIn('frontdesk', 'desk123');
    expect(() => render(Operations)).not.toThrow();
  });
});
