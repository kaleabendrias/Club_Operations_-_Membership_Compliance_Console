<script>
  import {
    getEvents, getCheckins, performCheckIn, markMissed,
    getCertifications, approveStep, rejectStep, getFieldTemplate,
    renderNotification, resetOperationsData,
  } from '../../application-services/operations-service.js';
  import { getMembers } from '../../application-services/member-service.js';
  import { checkPermission, getSession } from '../../application-services/auth-service.js';

  let events = $state([]);
  let members = $state([]);
  let selectedEvent = $state(null);
  let checkins = $state([]);
  let certs = $state([]);
  let notifications = $state([]);
  let msg = $state('');
  let msgType = $state('info');
  let loading = $state(true);

  let canCheckin = $derived(checkPermission('ops:checkin'));
  let canApprove = $derived(checkPermission('ops:cert-approve'));

  let tab = $state('events');

  async function loadAll() {
    loading = true;
    try {
      [events, members, certs] = await Promise.all([
        getEvents(), getMembers(), getCertifications(),
      ]);
    } catch { /* keep defaults */ }
    loading = false;
  }

  loadAll();

  function flash(text, type = 'info') { msg = text; msgType = type; }

  async function selectEvent(evt) {
    selectedEvent = evt;
    checkins = await getCheckins(evt.id);
    const tmpl = await getFieldTemplate(evt.fieldTemplate);
    if (tmpl) selectedEvent = { ...evt, _fields: tmpl.fields };
  }

  async function doCheckIn(memberId) {
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
    const result = await performCheckIn(selectedEvent.id, memberId, time);
    if (!result.ok) { flash(result.error, 'error'); return; }

    const member = members.find((m) => m.id === memberId);
    const note = renderNotification('checkinConfirm', {
      memberName: member ? `${member.firstName} ${member.lastName}` : memberId,
      eventName: selectedEvent.name,
      time,
      status: result.checkin.status,
    });
    if (note) notifications = [note, ...notifications];
    flash(`Checked in: ${result.checkin.status}`, 'ok');
    checkins = await getCheckins(selectedEvent.id);
  }

  async function doMarkMissed(memberId) {
    const result = await markMissed(selectedEvent.id, memberId);
    if (!result.ok) { flash(result.error, 'error'); return; }
    flash('Marked as missed', 'ok');
    checkins = await getCheckins(selectedEvent.id);
  }

  async function doApprove(certId, stepIdx) {
    const result = await approveStep(certId, stepIdx, '');
    if (!result.ok) { flash(result.error, 'error'); return; }
    flash('Step approved', 'ok');
    certs = await getCertifications();
  }

  async function doReject(certId, stepIdx) {
    const result = await rejectStep(certId, stepIdx, 'Rejected by reviewer');
    if (!result.ok) { flash(result.error, 'error'); return; }
    flash('Step rejected', 'ok');
    certs = await getCertifications();
  }

  async function reset() {
    await resetOperationsData();
    await loadAll();
    selectedEvent = null;
    checkins = [];
    flash('Reset to seed data', 'ok');
  }

  function checkedMemberIds() {
    return new Set(checkins.map((c) => c.memberId));
  }
</script>

<h1>Operations Center</h1>

{#if msg}
  <div class="flash" class:flash-ok={msgType === 'ok'} class:flash-error={msgType === 'error'}>{msg}</div>
{/if}

{#if loading}
  <p class="muted">Loading operations data...</p>
{:else}
<div class="tabs">
  <button class:active={tab === 'events'} onclick={() => tab = 'events'}>Events & Check-in</button>
  <button class:active={tab === 'certs'} onclick={() => tab = 'certs'}>Certifications</button>
  <button class="btn-reset" onclick={reset}>Reset</button>
</div>

{#if tab === 'events'}
  <div class="split">
    <div class="event-list">
      <h2>Events</h2>
      {#each events as evt}
        <button class="event-card" class:selected={selectedEvent?.id === evt.id} onclick={() => selectEvent(evt)}>
          <strong>{evt.name}</strong>
          <span class="meta">{evt.date} {evt.startTime}-{evt.endTime} &middot; Cap: {evt.capacity}</span>
        </button>
      {/each}
      {#if events.length === 0}<p class="muted">No events visible.</p>{/if}
    </div>

    <div class="event-detail">
      {#if selectedEvent}
        <h2>{selectedEvent.name}</h2>
        <p class="meta">
          {selectedEvent.date} &middot; {selectedEvent.startTime} - {selectedEvent.endTime}
          &middot; Template: <code>{selectedEvent.fieldTemplate}</code>
        </p>

        {#if selectedEvent._fields}
          <div class="field-tmpl">
            <h3>Field Template</h3>
            {#each selectedEvent._fields as f}
              <div class="field-row">
                <span class="field-label">{f.label}</span>
                <span class="field-type">{f.type}{f.required ? ' *' : ''}</span>
              </div>
            {/each}
          </div>
        {/if}

        <h3>Check-ins ({checkins.length})</h3>
        <table>
          <thead><tr><th>Member</th><th>Time</th><th>Status</th></tr></thead>
          <tbody>
            {#each checkins as c}
              <tr>
                <td>{c.memberId}</td>
                <td>{c.checkInTime ?? '—'}</td>
                <td><span class="status-badge status-{c.status}">{c.status}</span></td>
              </tr>
            {/each}
          </tbody>
        </table>

        {#if canCheckin}
          <h3>Record Check-in</h3>
          <div class="member-checkin-list">
            {#each members.filter((m) => !checkedMemberIds().has(m.id)) as m}
              <div class="checkin-row">
                <span>{m.firstName} {m.lastName}</span>
                <button class="btn-sm" onclick={() => doCheckIn(m.id)}>Check In</button>
                <button class="btn-sm btn-missed" onclick={() => doMarkMissed(m.id)}>Missed</button>
              </div>
            {/each}
          </div>
        {/if}
      {:else}
        <p class="muted">Select an event to view details and manage check-ins.</p>
      {/if}
    </div>
  </div>

  {#if notifications.length > 0}
    <div class="notif-section">
      <div class="notif-header">
        <h3>Notifications</h3>
        <div class="notif-actions">
          <button class="btn-sm" onclick={() => window.print()}>Print</button>
          <button class="btn-sm" onclick={() => {
            const text = notifications.join('\n');
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
            a.download = `notifications_${Date.now()}.txt`;
            a.click();
          }}>Export</button>
        </div>
      </div>
      {#each notifications as n}
        <div class="notif">{n}</div>
      {/each}
    </div>
  {/if}
{/if}

{#if tab === 'certs'}
  <h2>Certifications</h2>
  {#each certs as cert}
    <div class="cert-card">
      <div class="cert-header">
        <strong>{cert.name}</strong>
        <span class="status-badge status-{cert.status}">{cert.status}</span>
        <span class="meta">Member: {cert.memberId} &middot; Created: {cert.createdAt}</span>
      </div>
      <div class="steps">
        {#each cert.steps as step, i}
          <div class="step" class:approved={step.status === 'approved'} class:rejected={step.status === 'rejected'}>
            <span class="step-name">{step.name}</span>
            <span class="status-badge status-{step.status}">{step.status}</span>
            {#if step.approvedBy}<span class="meta">by {step.approvedBy} on {step.approvedAt}</span>{/if}
            {#if step.notes}<span class="meta note">"{step.notes}"</span>{/if}
            {#if step.status === 'pending' && canApprove}
              <button class="btn-sm" onclick={() => doApprove(cert.id, i)}>Approve</button>
              <button class="btn-sm btn-danger" onclick={() => doReject(cert.id, i)}>Reject</button>
            {/if}
          </div>
        {/each}
      </div>
      <details class="trace-log">
        <summary>Trace Log ({cert.traceLog.length} entries)</summary>
        {#each cert.traceLog as entry}
          <div class="trace-entry">
            <span class="trace-action">{entry.action}</span>
            <span class="trace-detail">{entry.detail}</span>
            <span class="trace-meta">by {entry.by} at {entry.at}</span>
          </div>
        {/each}
      </details>
    </div>
  {/each}
  {#if certs.length === 0}<p class="muted">No certifications found.</p>{/if}
{/if}
{/if}

<style>
  .tabs { display: flex; gap: 0.5rem; margin-bottom: 1rem; }
  .tabs button { padding: 0.5rem 1rem; border: 1px solid #cbd5e1; background: #fff; border-radius: 6px; cursor: pointer; font-size: 0.85rem; }
  .tabs button.active { background: #3b82f6; color: #fff; border-color: #3b82f6; }
  .btn-reset { margin-left: auto; background: #64748b; color: #fff; border-color: #64748b; }
  .split { display: grid; grid-template-columns: 260px 1fr; gap: 1rem; }
  @media (max-width: 768px) { .split { grid-template-columns: 1fr; } }
  .event-list { display: flex; flex-direction: column; gap: 0.5rem; }
  .event-card { text-align: left; padding: 0.6rem 0.75rem; background: #fff; border: 1px solid #e2e8f0; border-radius: 6px; cursor: pointer; }
  .event-card:hover { border-color: #93c5fd; }
  .event-card.selected { border-color: #3b82f6; background: #eff6ff; }
  .event-detail { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 1rem; }
  h2 { font-size: 1rem; margin: 0 0 0.5rem; }
  h3 { font-size: 0.9rem; margin: 0.75rem 0 0.4rem; }
  .meta { font-size: 0.78rem; color: #64748b; }
  .muted { color: #94a3b8; font-size: 0.85rem; }
  .field-tmpl { background: #f8fafc; border-radius: 6px; padding: 0.5rem 0.75rem; margin-bottom: 0.5rem; }
  .field-row { display: flex; justify-content: space-between; padding: 0.2rem 0; font-size: 0.82rem; }
  .field-label { font-weight: 500; }
  .field-type { color: #64748b; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 0.5rem; }
  th, td { text-align: left; padding: 0.4rem 0.6rem; border-bottom: 1px solid #f1f5f9; font-size: 0.82rem; }
  th { background: #f8fafc; text-transform: uppercase; font-size: 0.72rem; color: #475569; }
  .status-badge { padding: 0.1rem 0.4rem; border-radius: 3px; font-size: 0.72rem; font-weight: 600; }
  .status-on-time { background: #dcfce7; color: #166534; }
  .status-late { background: #fef3c7; color: #92400e; }
  .status-missed { background: #fee2e2; color: #991b1b; }
  .status-pending { background: #e2e8f0; color: #475569; }
  .status-approved { background: #dcfce7; color: #166534; }
  .status-rejected { background: #fee2e2; color: #991b1b; }
  .status-in-progress { background: #dbeafe; color: #1e40af; }
  .status-completed { background: #dcfce7; color: #166534; }
  .member-checkin-list { display: flex; flex-direction: column; gap: 0.35rem; }
  .checkin-row { display: flex; align-items: center; gap: 0.5rem; font-size: 0.85rem; }
  .btn-sm { padding: 0.25rem 0.5rem; background: #3b82f6; color: #fff; border: none; border-radius: 4px; cursor: pointer; font-size: 0.75rem; }
  .btn-missed { background: #f59e0b; }
  .btn-danger { background: #ef4444; }
  .notif-section { margin-top: 1rem; }
  .notif-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.4rem; }
  .notif-header h3 { margin: 0; }
  .notif-actions { display: flex; gap: 0.4rem; }
  .notif { background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 6px; padding: 0.4rem 0.6rem; font-size: 0.82rem; margin-bottom: 0.3rem; }
  .cert-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 1rem; margin-bottom: 0.75rem; }
  .cert-header { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; }
  .steps { margin: 0.5rem 0; }
  .step { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; padding: 0.35rem 0; border-bottom: 1px solid #f8fafc; font-size: 0.85rem; }
  .step.approved { opacity: 0.7; }
  .step-name { font-weight: 500; min-width: 140px; }
  .note { font-style: italic; }
  .trace-log { margin-top: 0.5rem; font-size: 0.78rem; color: #64748b; }
  .trace-log summary { cursor: pointer; }
  .trace-entry { padding: 0.2rem 0; border-bottom: 1px solid #f8fafc; }
  .trace-action { font-weight: 600; margin-right: 0.5rem; }
  .trace-meta { color: #94a3b8; margin-left: 0.5rem; }
  .flash { padding: 0.5rem 0.75rem; border-radius: 6px; font-size: 0.85rem; margin-bottom: 0.75rem; background: #f0f9ff; color: #0369a1; border: 1px solid #bae6fd; }
  .flash-ok { background: #f0fdf4; color: #15803d; border-color: #bbf7d0; }
  .flash-error { background: #fef2f2; color: #dc2626; border-color: #fecaca; }
</style>
