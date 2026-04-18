<script>
  import { resolveShareLink } from '../../application-services/document-service.js';

  let token = $state('');
  let docMeta = $state(null);
  let previewUrl = $state(null);
  let previewMime = $state('');
  let error = $state('');
  let loading = $state(true);

  async function resolve() {
    loading = true;
    error = '';
    previewUrl = null;

    // Extract token from the current hash: #/share/<token>
    const hash = window.location.hash.slice(1);
    token = hash.replace(/^\/share\//, '');

    const result = await resolveShareLink(token);
    if (result.error) { error = result.error; loading = false; return; }

    docMeta = result.docMeta;
    previewUrl = result.previewUrl;
    previewMime = result.previewMime;
    loading = false;
  }

  resolve();
</script>

<h1>Shared Document</h1>

{#if loading}
  <p class="muted">Resolving share link...</p>
{:else if error}
  <div class="error-card">
    <p class="error-icon">&#x26A0;</p>
    <p class="error-msg">{error}</p>
    <p class="muted">This link may have expired, reached its open limit, or been deactivated.</p>
  </div>
{:else if docMeta}
  <div class="doc-card">
    <div class="doc-meta">
      <h2>{docMeta.fileName}</h2>
      <div class="meta-row"><span class="label">Type:</span> {docMeta.mimeType}</div>
      <div class="meta-row"><span class="label">Size:</span> {(docMeta.size / 1024).toFixed(1)} KB</div>
      <div class="meta-row"><span class="label">Version:</span> v{docMeta.version}</div>
      {#if docMeta.uploadedAt}
        <div class="meta-row"><span class="label">Uploaded:</span> {docMeta.uploadedAt}</div>
      {/if}
      {#if docMeta.tags?.length > 0}
        <div class="meta-row"><span class="label">Tags:</span> {docMeta.tags.join(', ')}</div>
      {/if}
    </div>

    {#if previewUrl}
      <div class="preview">
        {#if previewMime === 'application/pdf'}
          <iframe src={previewUrl} title={docMeta.fileName}></iframe>
        {:else if previewMime.startsWith('image/')}
          <img src={previewUrl} alt={docMeta.fileName} />
        {:else}
          <iframe src={previewUrl} title={docMeta.fileName}></iframe>
        {/if}
      </div>
    {:else}
      <p class="muted">Preview not available for this file type.</p>
    {/if}
  </div>
{/if}

<style>
  .muted { color: #94a3b8; font-size: 0.85rem; }
  .error-card { background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 2rem; text-align: center; max-width: 480px; margin: 2rem auto; }
  .error-icon { font-size: 2rem; margin: 0 0 0.5rem; }
  .error-msg { font-size: 1rem; font-weight: 600; color: #dc2626; margin: 0 0 0.5rem; }
  .doc-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 1.25rem; }
  .doc-meta { margin-bottom: 1rem; }
  h2 { font-size: 1.1rem; margin: 0 0 0.75rem; }
  .meta-row { font-size: 0.85rem; color: #475569; margin-bottom: 0.25rem; }
  .label { font-weight: 600; color: #1e293b; }
  .preview { border: 1px solid #e2e8f0; border-radius: 6px; overflow: hidden; }
  iframe { width: 100%; height: 600px; border: none; display: block; }
  img { max-width: 100%; display: block; }
</style>
