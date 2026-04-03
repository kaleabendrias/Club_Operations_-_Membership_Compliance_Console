<script>
  import { listKeyIds, getSigningKey, checkPermission } from '../../application-services/auth-service.js';

  let canManage = $derived(checkPermission('compliance:manage'));
  let keyIds = $derived(canManage ? listKeyIds() : []);
  let expanded = $state(null);
  let keyContent = $state('');

  function toggleKey(id) {
    if (expanded === id) {
      expanded = null;
      keyContent = '';
      return;
    }
    const result = getSigningKey(id);
    expanded = id;
    keyContent = result.key ?? result.error;
  }
</script>

<h1>Signing Keys</h1>

{#if !canManage}
  <p class="muted">You do not have permission to view signing keys.</p>
{:else}
  <p>Bundled local signing keys for each tenant (seed data).</p>

  <div class="key-list">
    {#each keyIds as id}
      <div class="key-item">
        <button class="key-toggle" onclick={() => toggleKey(id)}>
          <span>{expanded === id ? '▾' : '▸'}</span>
          <code>{id}</code>
        </button>
        {#if expanded === id}
          <pre class="key-content">{keyContent}</pre>
        {/if}
      </div>
    {/each}
    {#if keyIds.length === 0}
      <p class="muted">No signing keys available.</p>
    {/if}
  </div>
{/if}

<style>
  .key-list { display: flex; flex-direction: column; gap: 0.5rem; }
  .key-item { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; }
  .key-toggle { display: flex; align-items: center; gap: 0.5rem; width: 100%; padding: 0.75rem 1rem; border: none; background: transparent; cursor: pointer; font-size: 0.925rem; text-align: left; }
  .key-toggle:hover { background: #f1f5f9; }
  .key-content { margin: 0; padding: 0.75rem 1rem; background: #f8fafc; border-top: 1px solid #e2e8f0; font-size: 0.8rem; white-space: pre-wrap; overflow-x: auto; }
  .muted { color: #94a3b8; }
</style>
