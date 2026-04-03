<script>
  import { searchTenants, setTenantActive, resetToSeed } from '../../application-services/tenant-service.js';
  import { getSession, checkPermission } from '../../application-services/auth-service.js';
  import { getPref, setPref } from '../../application-services/preferences-service.js';

  let query = $state(getPref('tenants.search', ''));
  let tenants = $state([]);
  let session = getSession();
  let canManage = $derived(checkPermission('settings:manage'));
  let msg = $state('');
  let msgType = $state('info');

  function flash(text, type = 'info') { msg = text; msgType = type; }

  async function refresh() {
    setPref('tenants.search', query);
    tenants = await searchTenants(query);
  }
  refresh();

  async function toggle(id, current) {
    const result = await setTenantActive(id, !current);
    if (result.ok === false) { flash(result.error, 'error'); return; }
    await refresh();
  }

  async function reset() {
    await resetToSeed();
    query = '';
    await refresh();
  }
</script>

<h1>Tenants</h1>

{#if msg}
  <div class="flash" class:flash-ok={msgType === 'ok'} class:flash-error={msgType === 'error'}>{msg}</div>
{/if}

<div class="toolbar">
  <input type="text" placeholder="Search tenants..." bind:value={query} oninput={refresh} />
  {#if canManage}<button onclick={reset}>Reset to Seed</button>{/if}
</div>

<div class="list">
  {#each tenants as t}
    <div class="tenant-card" class:selected={session?.tenantId === t.id}>
      <div class="tenant-header">
        <strong>{t.name}</strong>
        <span class="badge" class:inactive={!t.active}>{t.plan}</span>
      </div>
      <div class="tenant-meta"><code>{t.id}</code> &middot; {t.users.length} user(s) &middot; {t.settings.locale}</div>
      {#if canManage}
        <div class="tenant-actions"><button onclick={() => toggle(t.id, t.active)}>{t.active ? 'Deactivate' : 'Activate'}</button></div>
      {/if}
    </div>
  {/each}
  {#if tenants.length === 0}<p class="empty">No tenants match your search.</p>{/if}
</div>

<style>
  .toolbar { display: flex; gap: 0.75rem; margin-bottom: 1.5rem; flex-wrap: wrap; }
  .toolbar input { flex: 1; min-width: 200px; padding: 0.5rem 0.75rem; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 0.925rem; }
  .toolbar button, .tenant-actions button { padding: 0.5rem 1rem; border: none; border-radius: 6px; background: #3b82f6; color: #fff; cursor: pointer; font-size: 0.85rem; }
  .list { display: flex; flex-direction: column; gap: 0.75rem; }
  .tenant-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 1rem; }
  .tenant-card.selected { border-color: #3b82f6; box-shadow: 0 0 0 2px #bfdbfe; }
  .tenant-header { display: flex; justify-content: space-between; align-items: center; }
  .badge { font-size: 0.75rem; padding: 0.15rem 0.5rem; border-radius: 4px; background: #dbeafe; color: #1e40af; }
  .badge.inactive { background: #fee2e2; color: #991b1b; }
  .tenant-meta { font-size: 0.85rem; color: #64748b; margin: 0.5rem 0; }
  .tenant-actions { display: flex; gap: 0.5rem; }
  .empty { color: #94a3b8; text-align: center; padding: 2rem; }
  .flash { padding: 0.5rem 0.75rem; border-radius: 6px; font-size: 0.85rem; margin-bottom: 0.75rem; background: #f0f9ff; color: #0369a1; border: 1px solid #bae6fd; }
  .flash-ok { background: #f0fdf4; color: #15803d; border-color: #bbf7d0; }
  .flash-error { background: #fef2f2; color: #dc2626; border-color: #fecaca; }
</style>
