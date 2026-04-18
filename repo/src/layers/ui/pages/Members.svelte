<script>
  import { searchMembers, getMemberById, resetMembers } from '../../application-services/member-service.js';
  import { checkPermission } from '../../application-services/auth-service.js';
  import { getPref, setPref } from '../../application-services/preferences-service.js';
  import MemberDrawer from '../components/MemberDrawer.svelte';

  let query = $state(getPref('members.search', ''));
  let members = $state([]);
  let loading = $state(true);
  let selectedMember = $state(null);
  let canWrite = $derived(checkPermission('member:write'));

  async function refresh() {
    loading = true;
    setPref('members.search', query);
    try {
      members = await searchMembers(query);
      if (selectedMember) {
        const result = await getMemberById(selectedMember.id);
        selectedMember = result.member;
      }
    } catch {
      members = [];
    } finally {
      loading = false;
    }
  }

  refresh();

  function openDrawer(member) {
    selectedMember = member;
  }

  function closeDrawer() {
    selectedMember = null;
  }

  function reset() {
    resetMembers();
    query = '';
    selectedMember = null;
    refresh();
  }
</script>

<h1>Members</h1>

<div class="toolbar">
  <input
    type="text"
    placeholder="Search by name, DOB, ID type, tier, status..."
    bind:value={query}
    oninput={refresh}
  />
  {#if canWrite}
    <button class="btn-reset" onclick={reset}>Reset to Seed</button>
  {/if}
</div>

{#if loading}
  <p class="loading">Loading members...</p>
{:else}
  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>Name</th>
          <th>DOB</th>
          <th>ID Type</th>
          <th>Tier</th>
          <th>Status</th>
          <th>Points</th>
          <th>SV</th>
          <th>Risk</th>
        </tr>
      </thead>
      <tbody>
        {#each members as m}
          <tr class="clickable" onclick={() => openDrawer(m)}>
            <td class="name-cell">
              {m.firstName} {m.lastName}
              <span class="id-sub">{m.idNumber ?? '—'}</span>
            </td>
            <td>{m.dob ?? '—'}</td>
            <td>{m.idType}</td>
            <td>
              <span class="tier-badge tier-{m.tier.toLowerCase()}">{m.tier}</span>
            </td>
            <td class:inactive={m.status !== 'Active'}>{m.status}</td>
            <td class="num">{m.points}</td>
            <td class="num">${(m.storedValue ?? 0).toFixed(2)}</td>
            <td>
              {#if m.blacklisted}
                <span class="risk-dot black" title="Blacklisted">BL</span>
              {/if}
              {#if m.riskFlags.length > 0}
                <span class="risk-dot" title={m.riskFlags.join(', ')}>{m.riskFlags.length}</span>
              {/if}
            </td>
          </tr>
        {/each}
        {#if members.length === 0}
          <tr><td colspan="8" class="empty">No members match your search.</td></tr>
        {/if}
      </tbody>
    </table>
  </div>
{/if}

<MemberDrawer
  member={selectedMember}
  onClose={closeDrawer}
  onRefresh={refresh}
/>

<style>
  .toolbar {
    display: flex;
    gap: 0.75rem;
    margin-bottom: 1.25rem;
    flex-wrap: wrap;
  }
  .toolbar input {
    flex: 1;
    min-width: 220px;
    padding: 0.55rem 0.75rem;
    border: 1px solid #cbd5e1;
    border-radius: 6px;
    font-size: 0.925rem;
  }
  .btn-reset {
    padding: 0.55rem 1rem;
    border: none;
    border-radius: 6px;
    background: #64748b;
    color: #fff;
    cursor: pointer;
    font-size: 0.85rem;
  }
  .btn-reset:hover { background: #475569; }
  .loading { color: #64748b; font-size: 0.9rem; }
  .table-wrap {
    overflow-x: auto;
    background: #fff;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
  }
  table { width: 100%; border-collapse: collapse; min-width: 700px; }
  th, td { text-align: left; padding: 0.6rem 0.85rem; border-bottom: 1px solid #e2e8f0; }
  th {
    background: #f1f5f9;
    font-size: 0.78rem;
    text-transform: uppercase;
    color: #475569;
    font-weight: 600;
    position: sticky;
    top: 0;
  }
  .clickable { cursor: pointer; transition: background 0.1s; }
  .clickable:hover { background: #f8fafc; }
  .name-cell { white-space: nowrap; }
  .id-sub { display: block; font-size: 0.75rem; color: #94a3b8; }
  .num { font-variant-numeric: tabular-nums; text-align: right; }
  .inactive { color: #ef4444; font-weight: 500; }
  .tier-badge {
    display: inline-block;
    padding: 0.15rem 0.5rem;
    border-radius: 4px;
    font-size: 0.78rem;
    font-weight: 600;
  }
  .tier-standard { background: #e2e8f0; color: #334155; }
  .tier-plus { background: #dbeafe; color: #1e40af; }
  .tier-premium { background: #fef3c7; color: #92400e; }
  .risk-dot {
    display: inline-block;
    background: #fee2e2;
    color: #dc2626;
    font-size: 0.72rem;
    font-weight: 700;
    padding: 0.1rem 0.35rem;
    border-radius: 3px;
    margin-right: 0.2rem;
  }
  .risk-dot.black { background: #1e293b; color: #fff; }
  .empty { text-align: center; color: #94a3b8; padding: 2rem; }
</style>
