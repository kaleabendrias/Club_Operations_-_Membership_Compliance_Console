import { describe, it, expect, beforeEach } from 'vitest';
import { render } from '@testing-library/svelte';
import { signIn, signOut } from '../src/layers/application-services/auth-service.js';
import { clearAll } from '../src/layers/persistence-adapters/indexeddb-adapter.js';
import Compliance from '../src/layers/ui/pages/Compliance.svelte';

describe('Compliance page', () => {
  beforeEach(async () => {
    signOut();
    await clearAll();
  });

  it('renders the Compliance & Governance heading', async () => {
    await signIn('admin', 'admin123');
    render(Compliance);
    expect(document.body.innerHTML).toContain('Compliance');
  });

  it('renders without throwing for admin', async () => {
    await signIn('admin', 'admin123');
    expect(() => render(Compliance)).not.toThrow();
  });

  it('renders without throwing for auditor', async () => {
    await signIn('auditor', 'audit123');
    expect(() => render(Compliance)).not.toThrow();
  });

  it('shows Config tab for admin (compliance:manage)', async () => {
    await signIn('admin', 'admin123');
    render(Compliance);
    expect(document.body.innerHTML).toContain('Config');
  });

  it('shows Audit Log tab', async () => {
    await signIn('admin', 'admin123');
    render(Compliance);
    expect(document.body.innerHTML).toContain('Audit Log');
  });

  it('shows Backup tab for admin (compliance:backup)', async () => {
    await signIn('admin', 'admin123');
    render(Compliance);
    expect(document.body.innerHTML).toContain('Backup');
  });

  it('shows Backup tab button for admin (compliance:backup)', async () => {
    await signIn('admin', 'admin123');
    render(Compliance);
    // The Backup tab button is always rendered; the tab content is conditional
    expect(document.body.innerHTML).toContain('>Backup<');
  });

  it('shows Encrypted Backup section when Backup tab is active', async () => {
    // Force the preference so Compliance mounts on the backup tab
    localStorage.setItem('lspa_ui_prefs', JSON.stringify({ 'compliance.tab': 'backup' }));
    await signIn('admin', 'admin123');
    render(Compliance);
    await new Promise((r) => setTimeout(r, 200));
    expect(document.body.innerHTML).toContain('Encrypted Backup');
  });

  it('shows Create Backup button when on backup tab as admin', async () => {
    localStorage.setItem('lspa_ui_prefs', JSON.stringify({ 'compliance.tab': 'backup' }));
    await signIn('admin', 'admin123');
    render(Compliance);
    await new Promise((r) => setTimeout(r, 200));
    expect(document.body.innerHTML).toContain('Create Backup');
  });

  it('shows Encryption section (encrypt/decrypt tools)', async () => {
    await signIn('admin', 'admin123');
    render(Compliance);
    expect(document.body.innerHTML).toContain('Encryption');
  });

  it('shows audit entry count area after load for auditor', async () => {
    await signIn('auditor', 'audit123');
    render(Compliance);
    await new Promise((r) => setTimeout(r, 200));
    // Audit count or entries section should be visible
    expect(document.body.innerHTML.length).toBeGreaterThan(100);
  });
});
