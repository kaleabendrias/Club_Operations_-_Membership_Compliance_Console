import { describe, it, expect, beforeEach } from 'vitest';
import { render } from '@testing-library/svelte';
import { signIn, signOut } from '../src/layers/application-services/auth-service.js';
import { clearAll } from '../src/layers/persistence-adapters/indexeddb-adapter.js';
import Analytics from '../src/layers/ui/pages/Analytics.svelte';

describe('Analytics page', () => {
  beforeEach(async () => {
    signOut();
    await clearAll();
  });

  it('renders the Analytics heading', async () => {
    await signIn('admin', 'admin123');
    render(Analytics);
    expect(document.body.innerHTML).toContain('Analytics');
  });

  it('shows loading state before data resolves', async () => {
    await signIn('admin', 'admin123');
    render(Analytics);
    expect(document.body.innerHTML).toContain('Loading analytics');
  });

  it('renders without throwing for admin', async () => {
    await signIn('admin', 'admin123');
    expect(() => render(Analytics)).not.toThrow();
  });

  it('shows Attendance tab after data loads', async () => {
    await signIn('admin', 'admin123');
    render(Analytics);
    await new Promise((r) => setTimeout(r, 300));
    expect(document.body.innerHTML).toContain('Attendance');
  });

  it('shows Data Quality tab after data loads', async () => {
    await signIn('admin', 'admin123');
    render(Analytics);
    await new Promise((r) => setTimeout(r, 300));
    expect(document.body.innerHTML).toContain('Data Quality');
  });

  it('shows Leaderboard tab after data loads', async () => {
    await signIn('admin', 'admin123');
    render(Analytics);
    await new Promise((r) => setTimeout(r, 300));
    expect(document.body.innerHTML).toContain('Leaderboard');
  });

  it('shows effective report range after data loads', async () => {
    await signIn('admin', 'admin123');
    render(Analytics);
    await new Promise((r) => setTimeout(r, 300));
    expect(document.body.innerHTML).toContain('Effective report range');
  });

  it('renders without throwing for auditor (analytics:read)', async () => {
    await signIn('auditor', 'audit123');
    expect(() => render(Analytics)).not.toThrow();
  });

  it('renders without throwing for coach (no analytics:read — graceful denial)', async () => {
    await signIn('coach', 'coach123');
    expect(() => render(Analytics)).not.toThrow();
  });

  it('shows KPI cards after data loads for admin', async () => {
    await signIn('admin', 'admin123');
    render(Analytics);
    await new Promise((r) => setTimeout(r, 300));
    expect(document.body.innerHTML).toContain('Total Records');
  });
});
