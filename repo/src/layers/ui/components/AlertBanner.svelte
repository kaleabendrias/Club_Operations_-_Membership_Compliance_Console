<script>
  import { getAlerts, isDegraded, acknowledgeDegradation, getEffectiveRangeDays } from '../../application-services/analytics-service.js';

  let alerts = $state([]);
  let degraded = $state(false);
  let rangeDays = $state(365);
  let loaded = $state(false);

  async function load() {
    [alerts, degraded, rangeDays] = await Promise.all([
      getAlerts(),
      isDegraded(),
      getEffectiveRangeDays(),
    ]);
    loaded = true;
  }
  load();

  async function dismiss() {
    acknowledgeDegradation();
    degraded = false;
    rangeDays = await getEffectiveRangeDays();
  }
</script>

{#if loaded && alerts.length > 0}
  <div class="alert-banner">
    {#each alerts as a}
      <div class="alert-item" class:critical={a.severity === 'critical'}>
        <span class="sev">{a.severity === 'critical' ? 'CRITICAL' : 'WARNING'}</span>
        <span class="msg">{a.message}</span>
      </div>
    {/each}
    {#if degraded}
      <div class="degrade-notice">
        Non-essential previews and report ranges auto-degraded to {rangeDays} days.
        <button onclick={dismiss}>Acknowledge</button>
      </div>
    {/if}
  </div>
{/if}

<style>
  .alert-banner {
    background: #fef3c7;
    border: 1px solid #fbbf24;
    border-radius: 8px;
    padding: 0.6rem 1rem;
    margin-bottom: 1rem;
  }
  .alert-item {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    font-size: 0.85rem;
    padding: 0.25rem 0;
  }
  .alert-item.critical { color: #dc2626; }
  .sev {
    font-weight: 700;
    font-size: 0.72rem;
    padding: 0.1rem 0.35rem;
    border-radius: 3px;
    background: #fde68a;
    color: #92400e;
  }
  .alert-item.critical .sev { background: #fecaca; color: #991b1b; }
  .msg { flex: 1; }
  .degrade-notice {
    font-size: 0.82rem;
    color: #92400e;
    margin-top: 0.4rem;
    padding-top: 0.4rem;
    border-top: 1px solid #fde68a;
  }
  .degrade-notice button {
    margin-left: 0.5rem;
    padding: 0.2rem 0.5rem;
    border: 1px solid #d97706;
    background: #fff;
    border-radius: 4px;
    cursor: pointer;
    font-size: 0.78rem;
  }
</style>
