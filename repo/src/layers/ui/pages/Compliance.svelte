<script>
  import {
    getConfig, importConfig, getAuditLog, getAuditLogCount,
    getMaskedValue, getSensitiveFields, encryptField, decryptField,
    createBackup, restoreBackup,
  } from '../../application-services/compliance-service.js';
  import { checkPermission, getSession } from '../../application-services/auth-service.js';
  import { getPref, setPref } from '../../application-services/preferences-service.js';

  let config = $state(null);
  let auditEntries = $state(getAuditLog());
  let auditCount = $state(getAuditLogCount());
  let sensitiveFields = $state(getSensitiveFields());
  let configImportText = $state('');
  let backupJson = $state('');
  let restoreText = $state('');

  let msg = $state('');
  let msgType = $state('info');
  let encryptInput = $state('');
  let encryptedResult = $state(null);
  let decryptIv = $state('');
  let decryptCt = $state('');
  let decryptedResult = $state('');

  let canManage = $derived(checkPermission('compliance:manage'));
  let canBackup = $derived(checkPermission('compliance:backup'));
  let canAudit = $derived(checkPermission('audit:view'));
  let tab = $state(getPref('compliance.tab', 'config'));

  async function loadConfig() { config = await getConfig(); }
  loadConfig();

  function flash(text, type = 'info') { msg = text; msgType = type; }

  async function doImportConfig() {
    const result = await importConfig(configImportText);
    if (!result.ok) { flash(result.error, 'error'); return; }
    flash('Config imported successfully', 'ok');
    config = await getConfig();
    configImportText = '';
    auditEntries = getAuditLog();
    auditCount = getAuditLogCount();
  }

  async function doCreateBackup() {
    const result = await createBackup();
    if (result.error) { flash(result.error, 'error'); return; }
    backupJson = JSON.stringify(result.backup, null, 2);
    flash('Backup created — copy the JSON below', 'ok');
    auditEntries = getAuditLog();
    auditCount = getAuditLogCount();
  }

  async function doRestore() {
    const result = await restoreBackup(restoreText);
    if (!result.ok) { flash(result.error, 'error'); return; }
    flash('Backup restored successfully', 'ok');
    config = await getConfig();
    restoreText = '';
    auditEntries = getAuditLog();
    auditCount = getAuditLogCount();
  }

  async function doEncrypt() {
    if (!encryptInput) return;
    const result = await encryptField(encryptInput);
    if (result.error) { flash(result.error, 'error'); return; }
    encryptedResult = result;
    flash('Field encrypted', 'ok');
  }

  async function doDecrypt() {
    if (!decryptIv || !decryptCt) return;
    const result = await decryptField(decryptIv, decryptCt);
    if (result.error) { flash(result.error, 'error'); decryptedResult = ''; return; }
    decryptedResult = result.plaintext;
    flash('Field decrypted', 'ok');
  }

  function refreshAudit() {
    auditEntries = getAuditLog();
    auditCount = getAuditLogCount();
  }
</script>

<h1>Compliance & Governance</h1>

{#if msg}
  <div class="flash" class:flash-ok={msgType === 'ok'} class:flash-error={msgType === 'error'}>{msg}</div>
{/if}

<div class="tabs">
  <button class:active={tab === 'config'} onclick={() => { tab = 'config'; setPref('compliance.tab', tab); }}>Config</button>
  {#if canManage}<button class:active={tab === 'crypto'} onclick={() => { tab = 'crypto'; setPref('compliance.tab', tab); }}>Encryption</button>{/if}
  <button class:active={tab === 'audit'} onclick={() => { tab = 'audit'; setPref('compliance.tab', tab); refreshAudit(); }}>Audit Log</button>
  <button class:active={tab === 'backup'} onclick={() => { tab = 'backup'; setPref('compliance.tab', tab); }}>Backup</button>
</div>

{#if tab === 'config'}
  <section>
    <h2>Current Config (v{config?.version ?? '—'})</h2>
    <pre class="config-pre">{JSON.stringify(config?.settings, null, 2)}</pre>
  </section>
  {#if canManage}
    <section>
      <h2>Import Signed Config</h2>
      <p class="help">Paste a versioned, signed JSON config. Signature verified. No downgrades.</p>
      <textarea bind:value={configImportText} rows="6" placeholder="Paste signed config JSON..."></textarea>
      <button class="btn-primary" onclick={doImportConfig}>Import Config</button>
    </section>
  {/if}
  <section>
    <h2>Sensitive Fields</h2>
    <p class="help">Fields encrypted at rest (AES-256-GCM, PBKDF2-derived per-device key) and masked for read-only roles: {sensitiveFields.join(', ')}</p>
    <div class="mask-demo">
      <div class="mask-row"><span>DOB (e.g. 03/15/1990):</span> <code>{getMaskedValue('dob', '03/15/1990')}</code></div>
      <div class="mask-row"><span>Stored Value (e.g. 150.00):</span> <code>{getMaskedValue('storedValue', 150)}</code></div>
    </div>
  </section>
{/if}

{#if tab === 'crypto' && canManage}
  <section>
    <h2>Field Encryption Demo</h2>
    <p class="help">AES-256-GCM via Web Crypto API. Key derived per-device using PBKDF2 (600K iterations).</p>
    <h3>Encrypt</h3>
    <div class="crypto-row">
      <input bind:value={encryptInput} placeholder="Plaintext value" />
      <button class="btn-primary" onclick={doEncrypt}>Encrypt</button>
    </div>
    {#if encryptedResult}
      <div class="crypto-result">
        <div><strong>IV:</strong> <code>{encryptedResult.iv}</code></div>
        <div><strong>Ciphertext:</strong> <code class="break">{encryptedResult.ciphertext}</code></div>
      </div>
    {/if}
    <h3>Decrypt</h3>
    <div class="crypto-row">
      <input bind:value={decryptIv} placeholder="IV (base64)" />
      <input bind:value={decryptCt} placeholder="Ciphertext (base64)" />
      <button class="btn-primary" onclick={doDecrypt}>Decrypt</button>
    </div>
    {#if decryptedResult}<div class="crypto-result"><strong>Result:</strong> {decryptedResult}</div>{/if}
  </section>
{/if}

{#if tab === 'audit'}
  {#if canAudit}
    <section>
      <h2>Audit Log ({auditCount} entries)</h2>
      <button class="btn-outline" onclick={refreshAudit}>Refresh</button>
      <div class="audit-list">
        {#each auditEntries as e}
          <div class="audit-entry">
            <span class="audit-time">{new Date(e.timestamp).toLocaleString()}</span>
            <span class="audit-action">{e.action}</span>
            <span class="audit-detail">{e.detail}</span>
            <span class="audit-user">by {e.userId}</span>
          </div>
        {/each}
        {#if auditEntries.length === 0}<p class="muted">No audit entries yet.</p>{/if}
      </div>
    </section>
  {:else}<p class="muted">You do not have permission to view audit logs.</p>{/if}
{/if}

{#if tab === 'backup'}
  {#if canBackup}
    <section>
      <h2>Encrypted Backup</h2>
      <p class="help">Creates AES-256-GCM encrypted backup of all IndexedDB entity data. Key derived per-device.</p>
      <button class="btn-primary" onclick={doCreateBackup}>Create Backup</button>
      {#if backupJson}<textarea class="backup-area" readonly value={backupJson} rows="10"></textarea>{/if}
    </section>
    <section>
      <h2>Restore Backup</h2>
      <textarea bind:value={restoreText} rows="6" placeholder="Paste backup JSON..."></textarea>
      <button class="btn-primary" onclick={doRestore}>Restore</button>
    </section>
  {:else}<p class="muted">You do not have permission to manage backups.</p>{/if}
{/if}

<style>
  .tabs { display: flex; gap: 0.5rem; margin-bottom: 1rem; flex-wrap: wrap; }
  .tabs button { padding: 0.5rem 1rem; border: 1px solid #cbd5e1; background: #fff; border-radius: 6px; cursor: pointer; font-size: 0.85rem; }
  .tabs button.active { background: #3b82f6; color: #fff; border-color: #3b82f6; }
  section { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 1.25rem; margin-bottom: 1rem; }
  h2 { font-size: 1rem; margin: 0 0 0.5rem; color: #1e293b; }
  h3 { font-size: 0.9rem; margin: 0.75rem 0 0.4rem; color: #334155; }
  .help { font-size: 0.82rem; color: #64748b; margin: 0 0 0.5rem; }
  .muted { color: #94a3b8; }
  .config-pre { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 0.75rem; font-size: 0.8rem; overflow-x: auto; max-height: 300px; }
  textarea { width: 100%; padding: 0.5rem 0.75rem; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 0.85rem; font-family: monospace; box-sizing: border-box; resize: vertical; }
  .btn-primary { padding: 0.5rem 1rem; background: #3b82f6; color: #fff; border: none; border-radius: 6px; cursor: pointer; font-size: 0.85rem; margin-top: 0.5rem; }
  .btn-outline { padding: 0.4rem 0.75rem; border: 1px solid #cbd5e1; background: #fff; border-radius: 6px; cursor: pointer; font-size: 0.82rem; }
  .mask-demo { display: flex; flex-direction: column; gap: 0.3rem; }
  .mask-row { font-size: 0.85rem; }
  .crypto-row { display: flex; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 0.5rem; }
  .crypto-row input { flex: 1; min-width: 150px; padding: 0.4rem 0.6rem; border: 1px solid #cbd5e1; border-radius: 5px; font-size: 0.85rem; }
  .crypto-result { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 0.5rem 0.75rem; font-size: 0.82rem; margin-bottom: 0.5rem; }
  .break { word-break: break-all; }
  .backup-area { margin-top: 0.5rem; }
  .audit-list { max-height: 400px; overflow-y: auto; margin-top: 0.5rem; }
  .audit-entry { display: flex; gap: 0.5rem; flex-wrap: wrap; padding: 0.35rem 0; border-bottom: 1px solid #f8fafc; font-size: 0.8rem; }
  .audit-time { color: #64748b; min-width: 140px; }
  .audit-action { font-weight: 600; color: #1e40af; min-width: 150px; }
  .audit-detail { flex: 1; }
  .audit-user { color: #94a3b8; }
  .flash { padding: 0.5rem 0.75rem; border-radius: 6px; font-size: 0.85rem; margin-bottom: 0.75rem; background: #f0f9ff; color: #0369a1; border: 1px solid #bae6fd; }
  .flash-ok { background: #f0fdf4; color: #15803d; border-color: #bbf7d0; }
  .flash-error { background: #fef2f2; color: #dc2626; border-color: #fecaca; }
</style>
