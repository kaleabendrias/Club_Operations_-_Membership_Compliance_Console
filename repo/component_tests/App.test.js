import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import { signIn, signOut } from '../src/layers/application-services/auth-service.js';
import App from '../src/App.svelte';

describe('App', () => {
  beforeEach(() => { signOut(); });

  it('shows Login content when no session exists', () => {
    render(App);
    expect(document.body.innerHTML).toContain('login-shell');
  });

  it('shows nav rail when authenticated', async () => {
    await signIn('admin', 'admin123');
    render(App);
    expect(document.body.innerHTML).toContain('class="rail svelte-');
  });

  it('renders without throwing when unauthenticated', () => {
    expect(() => render(App)).not.toThrow();
  });

  it('renders without throwing when authenticated', async () => {
    await signIn('admin', 'admin123');
    expect(() => render(App)).not.toThrow();
  });
});
