import { describe, it, expect, beforeEach } from 'vitest';
import { render } from '@testing-library/svelte';
import { signIn, signOut } from '../src/layers/application-services/auth-service.js';
import { clearAll } from '../src/layers/persistence-adapters/indexeddb-adapter.js';
import Members from '../src/layers/ui/pages/Members.svelte';

describe('Members page', () => {
  beforeEach(async () => {
    signOut();
    await clearAll();
  });

  it('renders the Members heading', async () => {
    await signIn('admin', 'admin123');
    render(Members);
    expect(document.body.innerHTML).toContain('Members');
  });

  it('renders a search input', async () => {
    await signIn('admin', 'admin123');
    render(Members);
    expect(document.body.querySelector('input[type="text"]')).not.toBeNull();
  });

  it('shows Reset to Seed button for admin (member:write)', async () => {
    await signIn('admin', 'admin123');
    render(Members);
    expect(document.body.innerHTML).toContain('Reset to Seed');
  });

  it('does not show Reset to Seed button for coach (read-only)', async () => {
    await signIn('coach', 'coach123');
    render(Members);
    expect(document.body.innerHTML).not.toContain('Reset to Seed');
  });

  it('does not show Reset to Seed button for auditor (read-only)', async () => {
    await signIn('auditor', 'audit123');
    render(Members);
    expect(document.body.innerHTML).not.toContain('Reset to Seed');
  });

  it('renders member rows after data loads', async () => {
    await signIn('admin', 'admin123');
    render(Members);
    await new Promise((r) => setTimeout(r, 300));
    // Should show at least one member name from seed data
    expect(document.body.innerHTML).toContain('John');
  });

  it('renders without throwing for front desk role', async () => {
    await signIn('frontdesk', 'desk123');
    expect(() => render(Members)).not.toThrow();
  });

  it('search placeholder text is present', async () => {
    await signIn('admin', 'admin123');
    render(Members);
    expect(document.body.innerHTML).toContain('Search by name');
  });
});
