<script>
  /**
   * Modal that appears when a risk-blocked operation needs admin override.
   * Only Administrators can confirm.
   */
  let { visible = false, flags = [], blacklisted = false, onConfirm, onCancel } = $props();
</script>

{#if visible}
  <div class="overlay" onclick={onCancel} role="presentation">
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div class="modal" role="dialog" aria-modal="true" tabindex="-1" onclick={(e) => e.stopPropagation()} onkeydown={(e) => { if (e.key === 'Escape') onCancel(); }}>
      <h2>Risk Override Required</h2>
      <div class="alert">
        This member has active risk controls. Administrator confirmation is required to proceed.
      </div>

      <ul class="flags">
        {#if blacklisted}
          <li class="flag flag-black">Blacklisted</li>
        {/if}
        {#each flags as flag}
          <li class="flag">{flag}</li>
        {/each}
      </ul>

      <p class="warning">
        By confirming, you acknowledge the risk and authorize this operation under your administrator credentials.
      </p>

      <div class="actions">
        <button class="btn-cancel" onclick={onCancel}>Cancel</button>
        <button class="btn-confirm" onclick={onConfirm}>Confirm Override</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .overlay {
    position: fixed;
    inset: 0;
    background: rgba(0,0,0,0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
  }
  .modal {
    background: #fff;
    border-radius: 12px;
    padding: 1.75rem;
    width: 100%;
    max-width: 440px;
    box-shadow: 0 8px 32px rgba(0,0,0,0.18);
  }
  h2 { margin: 0 0 0.75rem; font-size: 1.1rem; color: #1e293b; }
  .alert {
    background: #fef2f2;
    border: 1px solid #fecaca;
    color: #991b1b;
    padding: 0.6rem 0.75rem;
    border-radius: 6px;
    font-size: 0.85rem;
    margin-bottom: 0.75rem;
  }
  .flags {
    list-style: none;
    padding: 0;
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
    margin: 0.75rem 0;
  }
  .flag {
    background: #fee2e2;
    color: #dc2626;
    padding: 0.25rem 0.6rem;
    border-radius: 4px;
    font-size: 0.8rem;
    font-weight: 600;
  }
  .flag-black { background: #1e293b; color: #fff; }
  .warning { font-size: 0.85rem; color: #64748b; margin: 0.75rem 0; }
  .actions { display: flex; gap: 0.75rem; justify-content: flex-end; margin-top: 1rem; }
  .btn-cancel {
    padding: 0.5rem 1rem;
    border: 1px solid #cbd5e1;
    background: #fff;
    border-radius: 6px;
    cursor: pointer;
    font-size: 0.85rem;
  }
  .btn-confirm {
    padding: 0.5rem 1rem;
    background: #dc2626;
    color: #fff;
    border: none;
    border-radius: 6px;
    cursor: pointer;
    font-size: 0.85rem;
    font-weight: 600;
  }
  .btn-confirm:hover { background: #b91c1c; }
</style>
