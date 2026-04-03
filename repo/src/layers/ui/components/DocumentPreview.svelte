<script>
  let { url = null, mimeType = '', fileName = '', onClose } = $props();
</script>

{#if url}
  <div class="preview-overlay" onclick={onClose} role="presentation">
    <!-- svelte-ignore a11y_no_static_element_interactions a11y_no_noninteractive_element_interactions a11y_interactive_supports_focus -->
    <div class="preview-panel" role="dialog" aria-modal="true" tabindex="-1" onclick={(e) => e.stopPropagation()} onkeydown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <header>
        <h3>{fileName}</h3>
        <button class="close" onclick={onClose}>&times;</button>
      </header>
      <div class="preview-body">
        {#if mimeType === 'application/pdf'}
          <iframe src={url} title={fileName}></iframe>
        {:else if mimeType.startsWith('image/')}
          <img src={url} alt={fileName} />
        {:else if mimeType === 'text/plain' || mimeType === 'text/csv'}
          <iframe src={url} title={fileName} class="text-frame"></iframe>
        {:else}
          <p class="unsupported">Preview not available. Use download instead.</p>
        {/if}
      </div>
    </div>
  </div>
{/if}

<style>
  .preview-overlay {
    position: fixed; inset: 0; background: rgba(0,0,0,0.5);
    z-index: 600; display: flex; align-items: center; justify-content: center;
  }
  .preview-panel {
    background: #fff; border-radius: 12px; width: 90vw; max-width: 900px;
    height: 80vh; display: flex; flex-direction: column; overflow: hidden;
  }
  header {
    display: flex; justify-content: space-between; align-items: center;
    padding: 0.75rem 1rem; border-bottom: 1px solid #e2e8f0;
  }
  h3 { margin: 0; font-size: 0.95rem; }
  .close { background: none; border: none; font-size: 1.5rem; cursor: pointer; color: #64748b; }
  .preview-body { flex: 1; overflow: auto; padding: 0; }
  iframe { width: 100%; height: 100%; border: none; }
  .text-frame { font-family: monospace; }
  img { max-width: 100%; height: auto; display: block; margin: 1rem auto; }
  .unsupported { text-align: center; padding: 3rem; color: #94a3b8; }
</style>
