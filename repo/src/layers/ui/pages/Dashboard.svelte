<script>
  import { getSession, currentPermissions } from '../../application-services/auth-service.js';
  import { getMembers } from '../../application-services/member-service.js';

  const session = getSession();
  const perms = currentPermissions();

  let members = $state([]);
  let loading = $state(true);
  let error = $state('');

  async function loadData() {
    loading = true;
    error = '';
    try {
      members = await getMembers();
    } catch (e) {
      error = 'Failed to load member data.';
      members = [];
    } finally {
      loading = false;
    }
  }

  loadData();

  let activeCount = $derived(members.filter((m) => m.status === 'Active').length);
  let riskCount = $derived(members.filter((m) => m.blacklisted || m.riskFlags.length > 0).length);
  let totalSV = $derived(members.reduce((s, m) => s + (m.storedValue ?? 0), 0));
  let totalPoints = $derived(members.reduce((s, m) => s + (m.points ?? 0), 0));
</script>

<h1>Dashboard</h1>

{#if session}
  <div class="session-bar">
    Signed in as <strong>{session.name}</strong>
    &middot; <span class="role-badge">{session.role}</span>
    &middot; Tenant: <code>{session.tenantId}</code>
    {#if session.locationId}&middot; Location: <code>{session.locationId}</code>{/if}
    {#if session.teamId}&middot; Team: <code>{session.teamId}</code>{/if}
  </div>
{/if}

{#if loading}
  <p class="loading">Loading dashboard data...</p>
{:else if error}
  <div class="error-msg">{error}</div>
{:else}
  <div class="cards">
    <div class="card">
      <div class="card-value">{members.length}</div>
      <div class="card-label">Visible Members</div>
    </div>
    <div class="card">
      <div class="card-value">{activeCount}</div>
      <div class="card-label">Active</div>
    </div>
    <div class="card">
      <div class="card-value">{riskCount}</div>
      <div class="card-label">Risk Flagged</div>
    </div>
    <div class="card">
      <div class="card-value">${totalSV.toFixed(0)}</div>
      <div class="card-label">Total Stored Value</div>
    </div>
    <div class="card">
      <div class="card-value">{totalPoints.toLocaleString()}</div>
      <div class="card-label">Total Points</div>
    </div>
  </div>

  <section class="info-section">
    <h2>Your Permissions</h2>
    <div class="perm-list">
      {#each perms as p}
        <span class="perm-tag">{p}</span>
      {/each}
    </div>
  </section>

  <section class="info-section">
    <h2>Member Overview</h2>
    {#if members.length === 0}
      <p class="muted">No members visible for your scope.</p>
    {:else}
      <table>
        <thead>
          <tr><th>Name</th><th>Tier</th><th>Status</th><th>Points</th><th>SV</th></tr>
        </thead>
        <tbody>
          {#each members as m}
            <tr>
              <td>{m.firstName} {m.lastName}</td>
              <td><span class="tier-badge tier-{m.tier.toLowerCase()}">{m.tier}</span></td>
              <td class:inactive={m.status !== 'Active'}>{m.status}</td>
              <td class="num">{m.points}</td>
              <td class="num">${(m.storedValue ?? 0).toFixed(2)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </section>
{/if}

<style>
  .session-bar {
    background: #eff6ff;
    border: 1px solid #bfdbfe;
    border-radius: 8px;
    padding: 0.6rem 1rem;
    font-size: 0.85rem;
    color: #1e40af;
    margin-bottom: 1.5rem;
  }
  .role-badge {
    background: #3b82f6;
    color: #fff;
    padding: 0.1rem 0.45rem;
    border-radius: 4px;
    font-size: 0.78rem;
    font-weight: 600;
  }
  .loading { color: #64748b; font-size: 0.9rem; }
  .error-msg { color: #dc2626; background: #fef2f2; border: 1px solid #fecaca; border-radius: 6px; padding: 0.6rem; font-size: 0.85rem; }
  .muted { color: #94a3b8; }
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(165px, 1fr));
    gap: 1rem;
    margin-bottom: 2rem;
  }
  .card {
    background: #fff;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 1.25rem;
  }
  .card-value { font-size: 1.6rem; font-weight: 700; color: #1e293b; }
  .card-label { font-size: 0.82rem; color: #64748b; margin-top: 0.2rem; }

  .info-section {
    background: #fff;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 1.25rem;
    margin-bottom: 1rem;
  }
  h2 { font-size: 1rem; margin: 0 0 0.75rem; color: #1e293b; }

  .perm-list { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .perm-tag {
    background: #f1f5f9;
    color: #475569;
    padding: 0.2rem 0.5rem;
    border-radius: 4px;
    font-size: 0.78rem;
    font-family: monospace;
  }

  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 0.5rem 0.85rem; border-bottom: 1px solid #f1f5f9; }
  th { font-size: 0.78rem; text-transform: uppercase; color: #475569; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .inactive { color: #ef4444; }

  .tier-badge {
    display: inline-block;
    padding: 0.12rem 0.45rem;
    border-radius: 4px;
    font-size: 0.75rem;
    font-weight: 600;
  }
  .tier-standard { background: #e2e8f0; color: #334155; }
  .tier-plus { background: #dbeafe; color: #1e40af; }
  .tier-premium { background: #fef3c7; color: #92400e; }
</style>
