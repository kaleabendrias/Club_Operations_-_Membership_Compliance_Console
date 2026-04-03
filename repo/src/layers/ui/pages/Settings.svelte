<script>
  import { getSession, checkPermission } from '../../application-services/auth-service.js';
  import { getTenantById } from '../../application-services/tenant-service.js';
  import { listStorageKeys, clearAllStorage } from '../../application-services/settings-service.js';

  let session = getSession();
  let tenant = $state(null);
  let storageKeys = $state([]);
  let canManage = $derived(checkPermission('settings:manage'));
  let msg = $state('');
  let msgType = $state('info');
  let confirmClear = $state(false);

  function flash(text, type = 'info') { msg = text; msgType = type; }

  async function loadTenant() {
    if (session) tenant = await getTenantById(session.tenantId);
  }
  async function refreshKeys() {
    storageKeys = await listStorageKeys();
  }
  loadTenant();
  refreshKeys();

  async function clearAll() {
    if (!confirmClear) {
      confirmClear = true;
      flash('Click again to confirm clearing ALL storage. This cannot be undone.', 'error');
      return;
    }
    const result = await clearAllStorage(true);
    if (!result.ok) { flash(result.error, 'error'); confirmClear = false; return; }
    flash('All storage cleared.', 'ok');
    storageKeys = await listStorageKeys();
    confirmClear = false;
  }
</script>

<h1>Settings</h1>

{#if msg}
  <div class="flash" class:flash-ok={msgType === 'ok'} class:flash-error={msgType === 'error'}>{msg}</div>
{/if}

<section>
  <h2>Current Session</h2>
  {#if session}
    <dl>
      <dt>User</dt><dd>{session.name}</dd>
      <dt>Role</dt><dd>{session.role}</dd>
      <dt>Tenant</dt><dd><code>{session.tenantId}</code></dd>
      <dt>Location</dt><dd><code>{session.locationId ?? 'all'}</code></dd>
      <dt>Team</dt><dd><code>{session.teamId ?? 'all'}</code></dd>
    </dl>
  {:else}
    <p class="muted">Not signed in.</p>
  {/if}
</section>

<section>
  <h2>Tenant Config</h2>
  {#if tenant}
    <dl>
      <dt>ID</dt><dd><code>{tenant.id}</code></dd>
      <dt>Name</dt><dd>{tenant.name}</dd>
      <dt>Theme</dt><dd>{tenant.settings.theme}</dd>
      <dt>Locale</dt><dd>{tenant.settings.locale}</dd>
      <dt>Max Sessions</dt><dd>{tenant.settings.maxSessions}</dd>
    </dl>
  {:else}
    <p class="muted">No tenant context.</p>
  {/if}
</section>

{#if canManage}
  <section>
    <h2>Entity Storage</h2>
    <p class="muted">{storageKeys.length} entity key(s) in IndexedDB.</p>
    <ul>{#each storageKeys as k}<li><code>{k}</code></li>{/each}</ul>
    <div class="actions">
      <button class:confirm-btn={confirmClear} onclick={clearAll}>{confirmClear ? 'Confirm Clear All' : 'Clear All Storage'}</button>
      <button onclick={refreshKeys}>Refresh</button>
    </div>
  </section>
{/if}

<style>
  section { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 1.25rem; margin-bottom: 1rem; }
  h2 { font-size: 1rem; margin: 0 0 0.75rem; color: #1e293b; }
  dl { display: grid; grid-template-columns: 120px 1fr; gap: 0.35rem 0.75rem; }
  dt { font-weight: 600; color: #475569; font-size: 0.85rem; }
  dd { margin: 0; }
  ul { list-style: none; padding: 0; }
  li { padding: 0.25rem 0; }
  .muted { color: #94a3b8; }
  .actions { display: flex; gap: 0.5rem; margin-top: 0.75rem; }
  .actions button { padding: 0.5rem 1rem; border: none; border-radius: 6px; background: #3b82f6; color: #fff; cursor: pointer; font-size: 0.85rem; }
  .confirm-btn { background: #ef4444 !important; }
  .flash { padding: 0.5rem 0.75rem; border-radius: 6px; font-size: 0.85rem; margin-bottom: 0.75rem; background: #f0f9ff; color: #0369a1; border: 1px solid #bae6fd; }
  .flash-ok { background: #f0fdf4; color: #15803d; border-color: #bbf7d0; }
  .flash-error { background: #fef2f2; color: #dc2626; border-color: #fecaca; }
</style>
