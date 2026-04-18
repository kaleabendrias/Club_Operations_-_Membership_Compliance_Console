<script>
  import {
    getAttendanceMetrics, getAttendanceByClass, getAttendanceByMember,
    getDataQuality, getAlerts, getEffectiveRangeDays,
    exportAttendanceCsv, exportAttendanceExcel, exportClassCsv, exportClassExcel,
    getLeaderboard, getLeaderboardSettings, saveLeaderboardSettings,
  } from '../../application-services/analytics-service.js';
  import { checkPermission } from '../../application-services/auth-service.js';
  import { getPref, setPref } from '../../application-services/preferences-service.js';
  import AlertBanner from '../components/AlertBanner.svelte';

  let metrics = $state(null);
  let byClass = $state([]);
  let byMember = $state([]);
  let quality = $state(null);
  let rangeDays = $state(365);
  let leaderboard = $state([]);
  let lbSettings = $state({ metric: 'points', limit: 10, minAttendance: 0 });
  let loading = $state(true);
  let canExport = $derived(checkPermission('analytics:export'));
  let tab = $state(getPref('analytics.tab', 'attendance'));

  async function loadData() {
    loading = true;
    try {
      [metrics, byClass, byMember, quality, rangeDays, leaderboard, lbSettings] = await Promise.all([
        getAttendanceMetrics(),
        getAttendanceByClass(),
        getAttendanceByMember(),
        getDataQuality(),
        getEffectiveRangeDays(),
        getLeaderboard(),
        getLeaderboardSettings(),
      ]);
    } catch { /* keep defaults */ }
    loading = false;
  }

  async function applyLbSettings() {
    await saveLeaderboardSettings(lbSettings);
    leaderboard = await getLeaderboard();
  }

  loadData();
</script>

<h1>Analytics</h1>
<AlertBanner />

{#if loading}
  <p class="muted">Loading analytics...</p>
{:else}
<div class="range-info">Effective report range: <strong>{rangeDays} days</strong></div>

<div class="tabs">
  <button class:active={tab === 'attendance'} onclick={() => { tab = 'attendance'; setPref('analytics.tab', tab); }}>Attendance</button>
  <button class:active={tab === 'quality'} onclick={() => { tab = 'quality'; setPref('analytics.tab', tab); }}>Data Quality</button>
  <button class:active={tab === 'leaderboard'} onclick={() => { tab = 'leaderboard'; setPref('analytics.tab', tab); }}>Leaderboard</button>
</div>

{#if tab === 'attendance'}
  {#if metrics}
    <div class="cards">
      <div class="card"><div class="card-value">{metrics.total}</div><div class="card-label">Total Records</div></div>
      <div class="card"><div class="card-value">{metrics.onTimeRate}%</div><div class="card-label">On Time</div></div>
      <div class="card"><div class="card-value">{metrics.lateRate}%</div><div class="card-label">Late</div></div>
      <div class="card"><div class="card-value">{metrics.missedRate}%</div><div class="card-label">Missed</div></div>
    </div>
  {/if}
  <section>
    <div class="section-header">
      <h2>By Class</h2>
      {#if canExport}
        <div class="export-btns">
          <button onclick={exportClassCsv}>CSV</button>
          <button onclick={exportClassExcel}>Excel</button>
        </div>
      {/if}
    </div>
    <div class="table-wrap"><table>
      <thead><tr><th>Class</th><th>Total</th><th>On Time</th><th>Late</th><th>Missed</th><th>On Time %</th></tr></thead>
      <tbody>{#each byClass as row}<tr><td>{row.className}</td><td class="num">{row.total}</td><td class="num">{row.onTime}</td><td class="num">{row.late}</td><td class="num">{row.missed}</td><td class="num">{row.onTimeRate}%</td></tr>{/each}</tbody>
    </table></div>
  </section>
  <section>
    <div class="section-header">
      <h2>By Member</h2>
      {#if canExport}
        <div class="export-btns">
          <button onclick={exportAttendanceCsv}>CSV</button>
          <button onclick={exportAttendanceExcel}>Excel</button>
        </div>
      {/if}
    </div>
    <div class="table-wrap"><table>
      <thead><tr><th>Member</th><th>Total</th><th>On Time</th><th>Late</th><th>Missed</th><th>On Time %</th><th>Late %</th><th>Missed %</th></tr></thead>
      <tbody>{#each byMember as row}<tr><td>{row.memberName}</td><td class="num">{row.total}</td><td class="num">{row.onTime}</td><td class="num">{row.late}</td><td class="num">{row.missed}</td><td class="num">{row.onTimeRate}%</td><td class="num">{row.lateRate}%</td><td class="num">{row.missedRate}%</td></tr>{/each}</tbody>
    </table></div>
  </section>
{/if}

{#if tab === 'leaderboard'}
  <section>
    <div class="section-header"><h2>Leaderboard</h2></div>
    <div class="lb-controls">
      <label>Metric:
        <select bind:value={lbSettings.metric}>
          <option value="points">Points</option>
          <option value="attendance">On-Time Attendance</option>
        </select>
      </label>
      <label>Top:
        <input type="number" min="1" max="100" bind:value={lbSettings.limit} style="width:60px" />
      </label>
      <label>Min check-ins:
        <input type="number" min="0" bind:value={lbSettings.minAttendance} style="width:60px" />
      </label>
      <button onclick={applyLbSettings}>Apply</button>
    </div>
    <div class="table-wrap"><table>
      <thead><tr><th>#</th><th>Member</th><th>Tier</th><th>Score</th><th>Total Check-ins</th><th>On-Time</th></tr></thead>
      <tbody>
        {#each leaderboard as row}
          <tr>
            <td class="num">{row.rank}</td>
            <td>{row.memberName}</td>
            <td>{row.tier}</td>
            <td class="num">{row.score}</td>
            <td class="num">{row.totalCheckins}</td>
            <td class="num">{row.onTimeCheckins}</td>
          </tr>
        {/each}
        {#if leaderboard.length === 0}<tr><td colspan="6" style="text-align:center;color:#94a3b8">No data</td></tr>{/if}
      </tbody>
    </table></div>
  </section>
{/if}

{#if tab === 'quality' && quality}
  <div class="cards">
    <div class="card"><div class="card-value">{quality.composite}</div><div class="card-label">Composite Score</div></div>
    <div class="card"><div class="card-value">{quality.completeness}%</div><div class="card-label">Completeness</div></div>
    <div class="card"><div class="card-value">{quality.consistency}%</div><div class="card-label">Consistency</div></div>
    <div class="card"><div class="card-value">{quality.timeliness}%</div><div class="card-label">Timeliness</div></div>
    <div class="card" class:warn={quality.duplicationRate > 2}><div class="card-value">{quality.duplicationRate}%</div><div class="card-label">Duplication Rate</div></div>
  </div>
  <section>
    <h2>Scoring Breakdown</h2>
    <div class="quality-bars">
      <div class="bar-row"><span class="bar-label">Completeness (30%)</span><div class="bar"><div class="bar-fill" style="width:{quality.completeness}%"></div></div><span class="bar-val">{quality.completeness}</span></div>
      <div class="bar-row"><span class="bar-label">Consistency (30%)</span><div class="bar"><div class="bar-fill" style="width:{quality.consistency}%"></div></div><span class="bar-val">{quality.consistency}</span></div>
      <div class="bar-row"><span class="bar-label">Duplication (20%)</span><div class="bar"><div class="bar-fill" style="width:{quality.duplicationScore}%"></div></div><span class="bar-val">{quality.duplicationScore}</span></div>
      <div class="bar-row"><span class="bar-label">Timeliness (20%)</span><div class="bar"><div class="bar-fill" style="width:{quality.timeliness}%"></div></div><span class="bar-val">{quality.timeliness}</span></div>
    </div>
  </section>
{/if}
{/if}

<style>
  .range-info { font-size: 0.82rem; color: #64748b; margin-bottom: 0.75rem; }
  .muted { color: #94a3b8; }
  .tabs { display: flex; gap: 0.5rem; margin-bottom: 1rem; }
  .tabs button { padding: 0.5rem 1rem; border: 1px solid #cbd5e1; background: #fff; border-radius: 6px; cursor: pointer; font-size: 0.85rem; }
  .tabs button.active { background: #3b82f6; color: #fff; border-color: #3b82f6; }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 0.75rem; margin-bottom: 1.25rem; }
  .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 1rem; }
  .card.warn { border-color: #f59e0b; background: #fffbeb; }
  .card-value { font-size: 1.5rem; font-weight: 700; color: #1e293b; }
  .card-label { font-size: 0.78rem; color: #64748b; }
  section { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 1rem; margin-bottom: 1rem; }
  .section-header { display: flex; justify-content: space-between; align-items: center; }
  h2 { font-size: 1rem; margin: 0 0 0.5rem; }
  .export-btns { display: flex; gap: 0.4rem; }
  .export-btns button { padding: 0.3rem 0.6rem; border: 1px solid #cbd5e1; background: #fff; border-radius: 4px; cursor: pointer; font-size: 0.75rem; }
  .export-btns button:hover { border-color: #3b82f6; color: #3b82f6; }
  .table-wrap { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 0.45rem 0.7rem; border-bottom: 1px solid #f1f5f9; font-size: 0.82rem; }
  th { background: #f8fafc; font-size: 0.72rem; text-transform: uppercase; color: #475569; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .quality-bars { display: flex; flex-direction: column; gap: 0.6rem; }
  .bar-row { display: flex; align-items: center; gap: 0.75rem; }
  .bar-label { width: 150px; font-size: 0.82rem; color: #475569; flex-shrink: 0; }
  .bar { flex: 1; height: 20px; background: #f1f5f9; border-radius: 4px; overflow: hidden; }
  .bar-fill { height: 100%; background: #3b82f6; border-radius: 4px; transition: width 0.3s; }
  .bar-val { width: 32px; text-align: right; font-size: 0.82rem; font-weight: 600; }
  .lb-controls { display: flex; gap: 1rem; align-items: center; flex-wrap: wrap; margin-bottom: 0.75rem; font-size: 0.85rem; }
  .lb-controls label { display: flex; align-items: center; gap: 0.35rem; }
  .lb-controls select, .lb-controls input { border: 1px solid #cbd5e1; border-radius: 4px; padding: 0.2rem 0.35rem; }
  .lb-controls button { padding: 0.3rem 0.75rem; background: #3b82f6; color: #fff; border: none; border-radius: 4px; cursor: pointer; font-size: 0.82rem; }
</style>
