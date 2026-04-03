<script>
  import { signIn } from '../../application-services/auth-service.js';

  let username = $state('');
  let password = $state('');
  let error = $state('');
  let submitting = $state(false);
  let { onLogin } = $props();

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting) return;
    error = '';
    submitting = true;
    try {
      const result = await signIn(username, password);
      if (result.error) {
        error = result.error;
        return;
      }
      onLogin(result.session);
    } catch (err) {
      error = 'Sign-in failed. Please try again.';
    } finally {
      submitting = false;
    }
  }
</script>

<div class="login-shell">
  <form class="login-card" onsubmit={handleSubmit}>
    <div class="brand">LSpa</div>
    <h1>Sign In</h1>

    {#if error}
      <div class="error">{error}</div>
    {/if}

    <label>
      <span>Username</span>
      <input type="text" bind:value={username} autocomplete="username" required disabled={submitting} />
    </label>

    <label>
      <span>Password</span>
      <input type="password" bind:value={password} autocomplete="current-password" required disabled={submitting} />
    </label>

    <button type="submit" disabled={submitting}>
      {submitting ? 'Signing in...' : 'Sign In'}
    </button>

    <details class="seed-hint">
      <summary>Demo credentials</summary>
      <table>
        <thead><tr><th>User</th><th>Pass</th><th>Role</th></tr></thead>
        <tbody>
          <tr><td>admin</td><td>admin123</td><td>Administrator</td></tr>
          <tr><td>frontdesk</td><td>desk123</td><td>Front Desk Staff</td></tr>
          <tr><td>coach</td><td>coach123</td><td>Coach</td></tr>
          <tr><td>auditor</td><td>audit123</td><td>Auditor</td></tr>
        </tbody>
      </table>
    </details>
  </form>
</div>

<style>
  .login-shell {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 100vh;
    background: #f1f5f9;
  }
  .login-card {
    background: #fff;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    padding: 2.5rem 2rem;
    width: 100%;
    max-width: 380px;
    box-shadow: 0 4px 24px rgba(0,0,0,0.06);
  }
  .brand {
    font-size: 1.5rem;
    font-weight: 800;
    color: #3b82f6;
    text-align: center;
    margin-bottom: 0.25rem;
  }
  h1 {
    text-align: center;
    font-size: 1.15rem;
    color: #475569;
    margin: 0 0 1.5rem;
    font-weight: 500;
  }
  label {
    display: block;
    margin-bottom: 1rem;
  }
  label span {
    display: block;
    font-size: 0.85rem;
    color: #475569;
    margin-bottom: 0.3rem;
    font-weight: 500;
  }
  input {
    width: 100%;
    padding: 0.6rem 0.75rem;
    border: 1px solid #cbd5e1;
    border-radius: 6px;
    font-size: 0.925rem;
    box-sizing: border-box;
  }
  input:focus {
    outline: none;
    border-color: #3b82f6;
    box-shadow: 0 0 0 2px #bfdbfe;
  }
  input:disabled { opacity: 0.6; }
  button[type="submit"] {
    width: 100%;
    padding: 0.7rem;
    background: #3b82f6;
    color: #fff;
    border: none;
    border-radius: 6px;
    font-size: 0.95rem;
    font-weight: 600;
    cursor: pointer;
    margin-top: 0.5rem;
  }
  button[type="submit"]:hover { background: #2563eb; }
  button[type="submit"]:disabled { opacity: 0.7; cursor: not-allowed; }
  .error {
    background: #fef2f2;
    color: #dc2626;
    padding: 0.5rem 0.75rem;
    border-radius: 6px;
    font-size: 0.85rem;
    margin-bottom: 1rem;
    border: 1px solid #fecaca;
  }
  .seed-hint {
    margin-top: 1.5rem;
    font-size: 0.8rem;
    color: #94a3b8;
  }
  .seed-hint summary { cursor: pointer; }
  .seed-hint table { width: 100%; margin-top: 0.5rem; border-collapse: collapse; }
  .seed-hint th, .seed-hint td {
    text-align: left;
    padding: 0.25rem 0.5rem;
    border-bottom: 1px solid #f1f5f9;
    font-size: 0.8rem;
  }
</style>
