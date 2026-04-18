import { describe, it, expect, beforeEach } from 'vitest';
import { render } from '@testing-library/svelte';
import { signIn, signOut } from '../src/layers/application-services/auth-service.js';
import { clearAll } from '../src/layers/persistence-adapters/indexeddb-adapter.js';
import Documents from '../src/layers/ui/pages/Documents.svelte';

describe('Documents page', () => {
  beforeEach(async () => {
    signOut();
    await clearAll();
  });

  it('renders the Documents heading', async () => {
    await signIn('admin', 'admin123');
    render(Documents);
    expect(document.body.innerHTML).toContain('Documents');
  });

  it('renders without throwing for admin', async () => {
    await signIn('admin', 'admin123');
    expect(() => render(Documents)).not.toThrow();
  });

  it('shows file upload input for users with document:write', async () => {
    await signIn('admin', 'admin123');
    render(Documents);
    expect(document.body.querySelector('input[type="file"]')).not.toBeNull();
  });

  it('shows file upload input for front desk (document:write)', async () => {
    await signIn('frontdesk', 'desk123');
    render(Documents);
    expect(document.body.querySelector('input[type="file"]')).not.toBeNull();
  });

  it('does not show upload input for auditor (read-only)', async () => {
    await signIn('auditor', 'audit123');
    render(Documents);
    expect(document.body.querySelector('input[type="file"]')).toBeNull();
  });

  it('does not show upload input for coach (no document:write)', async () => {
    await signIn('coach', 'coach123');
    render(Documents);
    expect(document.body.querySelector('input[type="file"]')).toBeNull();
  });

  it('renders document list area after load', async () => {
    await signIn('admin', 'admin123');
    render(Documents);
    await new Promise((r) => setTimeout(r, 200));
    // Empty state or list should be visible
    expect(document.body.innerHTML.length).toBeGreaterThan(50);
  });
});
