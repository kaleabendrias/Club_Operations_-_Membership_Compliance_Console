<script>
  import {
    uploadDocument, listDocuments, downloadDocument, previewDocument,
    createDocShareLink, updateDocTags, deleteDocument,
    DEFAULT_CHUNK_SIZE, MAX_FILE_SIZE,
  } from '../../application-services/document-service.js';
  import { checkPermission } from '../../application-services/auth-service.js';
  import DocumentPreview from '../components/DocumentPreview.svelte';

  let docs = $state([]);
  let query = $state('');
  let uploadProgress = $state(null);
  let uploadMsg = $state('');
  let tagInput = $state('');
  let editingTagsId = $state(null);
  let editTags = $state([]);

  let previewUrl = $state(null);
  let previewMime = $state('');
  let previewName = $state('');
  let flashMsg = $state('');
  let flashType = $state('info');

  let canWrite = $derived(checkPermission('document:write'));
  let canShare = $derived(checkPermission('document:share'));

  async function refresh() {
    docs = await listDocuments(query);
  }

  refresh();

  function flash(msg, type = 'info') {
    flashMsg = msg;
    flashType = type;
  }

  async function handleUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    uploadMsg = `Uploading ${file.name}...`;
    uploadProgress = 0;
    const result = await uploadDocument(file, { tags: [] }, (pct) => { uploadProgress = pct; });
    uploadProgress = null;
    if (!result.ok) { flash(result.error, 'error'); uploadMsg = ''; return; }
    uploadMsg = '';
    flash(`Uploaded ${result.doc.fileName} v${result.doc.version}`, 'ok');
    e.target.value = '';
    await refresh();
  }

  async function handleDownload(doc) {
    const result = await downloadDocument(doc.id);
    if (!result.blob) { flash(result.error, 'error'); return; }
    const url = URL.createObjectURL(result.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    flash(`Downloaded with watermark: ${result.watermark}`, 'info');
  }

  async function handlePreview(doc) {
    const result = await previewDocument(doc.id);
    if (result.error) { flash(result.error, 'error'); return; }
    previewUrl = result.url;
    previewMime = result.mimeType;
    previewName = result.fileName;
  }

  function closePreview() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
  }

  async function handleShare(doc) {
    const result = await createDocShareLink(doc.id);
    if (!result.link) { flash(result.error, 'error'); return; }
    flash(`Share link: ${result.link.token} (expires ${result.link.expiresAt}, max ${result.link.maxOpens} opens)`, 'ok');
  }

  function startEditTags(doc) {
    editingTagsId = doc.id;
    editTags = [...doc.tags];
    tagInput = '';
  }

  function addTag() {
    const t = tagInput.trim();
    if (t && !editTags.includes(t)) editTags = [...editTags, t];
    tagInput = '';
  }

  function removeTag(tag) {
    editTags = editTags.filter((t) => t !== tag);
  }

  async function saveTags() {
    await updateDocTags(editingTagsId, editTags);
    editingTagsId = null;
    await refresh();
  }

  async function handleDelete(doc) {
    const result = await deleteDocument(doc.id);
    if (!result.ok) { flash(result.error, 'error'); return; }
    flash(`Deleted ${doc.fileName}`, 'ok');
    await refresh();
  }

  function formatSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1048576).toFixed(1)} MB`;
  }
</script>

<h1>Documents</h1>

{#if flashMsg}
  <div class="flash" class:flash-ok={flashType === 'ok'} class:flash-error={flashType === 'error'}>
    {flashMsg}
  </div>
{/if}

<div class="info-bar">
  Chunk size: {formatSize(DEFAULT_CHUNK_SIZE)} &middot; Max file: {formatSize(MAX_FILE_SIZE)}
</div>

<div class="toolbar">
  <input type="text" placeholder="Search documents..." bind:value={query} oninput={refresh} />
  {#if canWrite}
    <label class="upload-btn">
      Upload
      <input type="file" onchange={handleUpload} hidden />
    </label>
  {/if}
</div>

{#if uploadProgress !== null}
  <div class="progress">
    <div class="progress-bar" style="width:{uploadProgress}%"></div>
    <span>{uploadMsg} {uploadProgress}%</span>
  </div>
{/if}

<div class="table-wrap">
  <table>
    <thead>
      <tr><th>File</th><th>Type</th><th>Size</th><th>Ver</th><th>Tags</th><th>Uploaded</th><th>Actions</th></tr>
    </thead>
    <tbody>
      {#each docs as d}
        <tr>
          <td class="file-cell">
            {d.fileName}
            {#if d.memberId}<span class="sub">{d.memberId}</span>{/if}
          </td>
          <td><code>{d.mimeType.split('/')[1] ?? d.mimeType}</code></td>
          <td class="num">{formatSize(d.size)}</td>
          <td class="num">v{d.version}</td>
          <td>
            {#if editingTagsId === d.id}
              <div class="tag-edit">
                {#each editTags as t}
                  <span class="tag">{t} <button onclick={() => removeTag(t)}>&times;</button></span>
                {/each}
                <input bind:value={tagInput} placeholder="tag" onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTag(); }}} />
                <button class="btn-xs" onclick={saveTags}>Save</button>
              </div>
            {:else}
              <div class="tags">
                {#each d.tags as t}<span class="tag">{t}</span>{/each}
                {#if canWrite}<button class="btn-xs" onclick={() => startEditTags(d)}>Edit</button>{/if}
              </div>
            {/if}
          </td>
          <td class="sub">{new Date(d.uploadedAt).toLocaleDateString()}</td>
          <td class="actions">
            <button class="btn-sm" onclick={() => handlePreview(d)}>Preview</button>
            <button class="btn-sm" onclick={() => handleDownload(d)}>Download</button>
            {#if canShare}<button class="btn-sm" onclick={() => handleShare(d)}>Share</button>{/if}
            {#if canWrite}<button class="btn-sm btn-danger" onclick={() => handleDelete(d)}>Del</button>{/if}
          </td>
        </tr>
      {/each}
      {#if docs.length === 0}
        <tr><td colspan="7" class="empty">No documents. Upload a file to get started.</td></tr>
      {/if}
    </tbody>
  </table>
</div>

<DocumentPreview url={previewUrl} mimeType={previewMime} fileName={previewName} onClose={closePreview} />

<style>
  .info-bar { font-size: 0.78rem; color: #64748b; margin-bottom: 0.75rem; }
  .toolbar { display: flex; gap: 0.75rem; margin-bottom: 1rem; flex-wrap: wrap; }
  .toolbar input {
    flex: 1; min-width: 200px; padding: 0.5rem 0.75rem;
    border: 1px solid #cbd5e1; border-radius: 6px; font-size: 0.925rem;
  }
  .upload-btn {
    padding: 0.5rem 1rem; background: #3b82f6; color: #fff;
    border-radius: 6px; cursor: pointer; font-size: 0.85rem; font-weight: 600;
  }
  .progress {
    background: #f1f5f9; border-radius: 6px; overflow: hidden;
    margin-bottom: 1rem; position: relative; height: 28px;
  }
  .progress-bar { height: 100%; background: #3b82f6; transition: width 0.2s; }
  .progress span {
    position: absolute; inset: 0; display: flex; align-items: center;
    justify-content: center; font-size: 0.8rem; color: #334155;
  }
  .table-wrap { overflow-x: auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; }
  table { width: 100%; border-collapse: collapse; min-width: 720px; }
  th, td { text-align: left; padding: 0.55rem 0.75rem; border-bottom: 1px solid #e2e8f0; font-size: 0.85rem; }
  th { background: #f1f5f9; font-size: 0.75rem; text-transform: uppercase; color: #475569; }
  .file-cell { font-weight: 500; }
  .sub { display: block; font-size: 0.72rem; color: #94a3b8; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .actions { display: flex; gap: 0.3rem; flex-wrap: wrap; }
  .btn-sm {
    padding: 0.25rem 0.5rem; background: #3b82f6; color: #fff;
    border: none; border-radius: 4px; cursor: pointer; font-size: 0.75rem;
  }
  .btn-sm:hover { background: #2563eb; }
  .btn-danger { background: #ef4444; }
  .btn-danger:hover { background: #dc2626; }
  .btn-xs {
    padding: 0.15rem 0.4rem; background: #e2e8f0; color: #334155;
    border: none; border-radius: 3px; cursor: pointer; font-size: 0.72rem;
  }
  .tags { display: flex; gap: 0.3rem; flex-wrap: wrap; align-items: center; }
  .tag {
    background: #eff6ff; color: #1e40af; padding: 0.1rem 0.4rem;
    border-radius: 3px; font-size: 0.72rem; display: inline-flex; align-items: center; gap: 0.2rem;
  }
  .tag button { background: none; border: none; cursor: pointer; font-size: 0.75rem; color: #64748b; padding: 0; }
  .tag-edit { display: flex; gap: 0.3rem; flex-wrap: wrap; align-items: center; }
  .tag-edit input { padding: 0.15rem 0.4rem; border: 1px solid #cbd5e1; border-radius: 3px; font-size: 0.75rem; width: 60px; }
  .empty { text-align: center; color: #94a3b8; padding: 2rem; }
  .flash {
    padding: 0.5rem 0.75rem; border-radius: 6px; font-size: 0.85rem;
    margin-bottom: 0.75rem; background: #f0f9ff; color: #0369a1; border: 1px solid #bae6fd;
  }
  .flash-ok { background: #f0fdf4; color: #15803d; border-color: #bbf7d0; }
  .flash-error { background: #fef2f2; color: #dc2626; border-color: #fecaca; }
</style>
