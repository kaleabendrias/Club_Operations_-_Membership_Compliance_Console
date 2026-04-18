import { describe, it, expect, beforeEach } from 'vitest';
import { render } from '@testing-library/svelte';
import { signOut } from '../src/layers/application-services/auth-service.js';
import Login from '../src/layers/ui/pages/Login.svelte';

describe('Login page', () => {
  beforeEach(() => { signOut(); });

  it('renders the login shell container', () => {
    render(Login, { props: { onLogin: () => {} } });
    expect(document.body.innerHTML).toContain('login-shell');
  });

  it('renders the brand name', () => {
    render(Login, { props: { onLogin: () => {} } });
    expect(document.body.innerHTML).toContain('LSpa');
  });

  it('renders the Sign In heading', () => {
    render(Login, { props: { onLogin: () => {} } });
    expect(document.body.innerHTML).toContain('Sign In');
  });

  it('renders a username input', () => {
    render(Login, { props: { onLogin: () => {} } });
    expect(document.body.querySelector('input[type="text"]')).not.toBeNull();
  });

  it('renders a password input', () => {
    render(Login, { props: { onLogin: () => {} } });
    expect(document.body.querySelector('input[type="password"]')).not.toBeNull();
  });

  it('renders the submit button', () => {
    render(Login, { props: { onLogin: () => {} } });
    expect(document.body.querySelector('button[type="submit"]')).not.toBeNull();
  });

  it('submit button shows Sign In text initially', () => {
    render(Login, { props: { onLogin: () => {} } });
    expect(document.body.innerHTML).toContain('>Sign In<');
  });

  it('renders demo credentials hint', () => {
    render(Login, { props: { onLogin: () => {} } });
    expect(document.body.innerHTML).toContain('Demo credentials');
  });

  it('does not show an error message initially', () => {
    render(Login, { props: { onLogin: () => {} } });
    expect(document.body.querySelector('.error')).toBeNull();
  });
});
