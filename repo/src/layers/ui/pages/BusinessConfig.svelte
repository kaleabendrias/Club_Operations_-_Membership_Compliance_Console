<script>
  import {
    getRatePlans, getTaxAndFees, getPaymentMethods, lookupDictionary, importBusinessConfig,
  } from '../../application-services/business-config-service.js';
  import { checkPermission } from '../../application-services/auth-service.js';

  let ratePlans = $state([]);
  let taxAndFees = $state([]);
  let paymentMethods = $state([]);
  let loading = $state(true);
  let msg = $state('');
  let msgType = $state('info');
  let importJson = $state('');
  let tab = $state('plans');
  let canManage = $derived(checkPermission('compliance:manage'));

  function flash(text, type = 'info') { msg = text; msgType = type; }

  async function loadAll() {
    loading = true;
    try {
      [ratePlans, taxAndFees, paymentMethods] = await Promise.all([
        getRatePlans(), getTaxAndFees(), getPaymentMethods(),
      ]);
    } catch { /* keep defaults */ }
    loading = false;
  }

  async function doImport() {
    if (!importJson.trim()) { flash('Paste a signed config JSON first', 'error'); return; }
    const result = await importBusinessConfig(importJson);
    if (!result.ok) { flash(result.error, 'error'); return; }
    flash('Business config imported successfully', 'ok');
    importJson = '';
    await loadAll();
  }

  loadAll();
</script>

<h1>Business Configuration</h1>

{#if msg}
  <div class="flash" class:flash-ok={msgType === 'ok'} class:flash-error={msgType === 'error'}>{msg}</div>
{/if}

{#if loading}
  <p class="muted">Loading business configuration...</p>
{:else}

<div class="tabs">
  <button class:active={tab === 'plans'} onclick={() => tab = 'plans'}>Rate Plans</button>
  <button class:active={tab === 'taxes'} onclick={() => tab = 'taxes'}>Tax & Fees</button>
  <button class:active={tab === 'payments'} onclick={() => tab = 'payments'}>Payment Methods</button>
  {#if canManage}<button class:active={tab === 'import'} onclick={() => tab = 'import'}>Import Update</button>{/if}
</div>

{#if tab === 'plans'}
  <section>
    <h2>Active Rate Plans</h2>
    <div class="table-wrap"><table>
      <thead><tr><th>ID</th><th>Name</th><th>Price</th><th>Billing</th><th>Features</th></tr></thead>
      <tbody>
        {#each ratePlans as p}
          <tr>
            <td><code>{p.id}</code></td>
            <td>{p.name}</td>
            <td class="num">${p.price}</td>
            <td>{p.billingCycle}</td>
            <td class="features">{(p.features ?? []).join(', ')}</td>
          </tr>
        {/each}
        {#if ratePlans.length === 0}<tr><td colspan="5" class="empty">No active rate plans</td></tr>{/if}
      </tbody>
    </table></div>
  </section>
{/if}

{#if tab === 'taxes'}
  <section>
    <h2>Tax & Fee Table</h2>
    <div class="table-wrap"><table>
      <thead><tr><th>Name</th><th>Type</th><th>Rate</th><th>Applies To</th></tr></thead>
      <tbody>
        {#each taxAndFees as t}
          <tr>
            <td>{t.name}</td>
            <td>{t.type}</td>
            <td class="num">{t.rate}%</td>
            <td>{(t.appliesTo ?? []).join(', ')}</td>
          </tr>
        {/each}
        {#if taxAndFees.length === 0}<tr><td colspan="4" class="empty">No active entries</td></tr>{/if}
      </tbody>
    </table></div>
  </section>
{/if}

{#if tab === 'payments'}
  <section>
    <h2>Payment Methods</h2>
    <div class="table-wrap"><table>
      <thead><tr><th>ID</th><th>Name</th><th>Enabled</th></tr></thead>
      <tbody>
        {#each paymentMethods as pm}
          <tr>
            <td><code>{pm.id}</code></td>
            <td>{pm.name}</td>
            <td>{pm.enabled ? 'Yes' : 'No'}</td>
          </tr>
        {/each}
        {#if paymentMethods.length === 0}<tr><td colspan="3" class="empty">No payment methods</td></tr>{/if}
      </tbody>
    </table></div>
  </section>
{/if}

{#if tab === 'import' && canManage}
  <section>
    <h2>Import Signed Hot-Update</h2>
    <p class="muted">Paste a signed business config JSON below. The signature is verified before applying.</p>
    <textarea bind:value={importJson} placeholder="&#123;&quot;version&quot;: 2, &quot;signature&quot;: &quot;...&quot;, ...&#125;" rows="10"></textarea>
    <button class="btn-primary" onclick={doImport}>Import</button>
  </section>
{/if}

{/if}

<style>
  .muted { color: #94a3b8; font-size: 0.85rem; }
  .tabs { display: flex; gap: 0.5rem; margin-bottom: 1rem; flex-wrap: wrap; }
  .tabs button { padding: 0.5rem 1rem; border: 1px solid #cbd5e1; background: #fff; border-radius: 6px; cursor: pointer; font-size: 0.85rem; }
  .tabs button.active { background: #3b82f6; color: #fff; border-color: #3b82f6; }
  section { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 1rem; margin-bottom: 1rem; }
  h2 { font-size: 1rem; margin: 0 0 0.75rem; }
  .table-wrap { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 0.45rem 0.7rem; border-bottom: 1px solid #f1f5f9; font-size: 0.82rem; }
  th { background: #f8fafc; font-size: 0.72rem; text-transform: uppercase; color: #475569; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .features { color: #64748b; font-size: 0.78rem; }
  .empty { text-align: center; color: #94a3b8; padding: 1rem; }
  textarea { width: 100%; border: 1px solid #cbd5e1; border-radius: 6px; padding: 0.5rem; font-size: 0.82rem; font-family: monospace; resize: vertical; box-sizing: border-box; margin-bottom: 0.75rem; }
  .btn-primary { padding: 0.5rem 1.25rem; background: #3b82f6; color: #fff; border: none; border-radius: 6px; cursor: pointer; font-size: 0.85rem; }
  .flash { padding: 0.5rem 0.75rem; border-radius: 6px; font-size: 0.85rem; margin-bottom: 0.75rem; background: #f0f9ff; color: #0369a1; border: 1px solid #bae6fd; }
  .flash-ok { background: #f0fdf4; color: #15803d; border-color: #bbf7d0; }
  .flash-error { background: #fef2f2; color: #dc2626; border-color: #fecaca; }
</style>
