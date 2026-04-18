<script>
  import {
    updateMemberProfile, changeMemberTier, adjustPoints,
    adjustStoredValue, checkMemberRisk, TIERS, STATUSES, ID_TYPES,
  } from '../../application-services/member-service.js';
  import {
    getCouponsForMember, issueCoupon, redeemCoupon, COUPON_VALUES,
  } from '../../application-services/coupon-service.js';
  import { checkPermission } from '../../application-services/auth-service.js';
  import RiskOverrideModal from './RiskOverrideModal.svelte';

  let { member = null, onClose, onRefresh } = $props();

  let editMode = $state(false);
  let form = $state({});
  let msg = $state('');
  let msgType = $state('info');
  let busy = $state(false);

  let coupons = $state([]);
  let newCouponValue = $state(5);
  let newCouponExp = $state('');

  let pointsDelta = $state(0);
  let svDelta = $state(0);

  let riskModal = $state(false);
  let riskFlags = $state([]);
  let riskBlacklisted = $state(false);
  let pendingRiskAction = $state(null);

  let canWrite = $derived(checkPermission('member:write'));
  let canChangeTier = $derived(checkPermission('member:change-tier'));
  let canAdjustBalance = $derived(checkPermission('balance:adjust'));
  let canIssueCoupon = $derived(checkPermission('coupon:issue'));
  let canRedeemCoupon = $derived(checkPermission('coupon:redeem'));
  let canOverrideRisk = $derived(checkPermission('risk:override'));

  $effect(() => {
    if (member) {
      form = { firstName: member.firstName, lastName: member.lastName, dob: member.dob, idType: member.idType, status: member.status, idNumber: '' };
      getCouponsForMember(member.id).then((c) => { coupons = c; });
      msg = '';
      editMode = false;
      pointsDelta = 0;
      svDelta = 0;
      newCouponValue = 5;
      newCouponExp = '';
    }
  });

  function flash(text, type = 'info') { msg = text; msgType = type; }

  async function saveProfile() {
    busy = true;
    try {
      const updates = { ...form };
      if (!updates.idNumber) delete updates.idNumber;
      const result = await updateMemberProfile(member.id, updates);
      if (!result.ok) { flash(result.error, 'error'); return; }
      flash('Profile updated', 'ok');
      editMode = false;
      onRefresh();
    } finally { busy = false; }
  }

  async function handleTierChange(newTier) {
    busy = true;
    try {
      const result = await changeMemberTier(member.id, newTier);
      if (!result.ok) { flash(result.error, 'error'); return; }
      flash(`Tier changed to ${newTier}`, 'ok');
      onRefresh();
    } finally { busy = false; }
  }

  async function handlePointsAdjust() {
    if (pointsDelta === 0) return;
    const result = await adjustPoints(member.id, pointsDelta);
    if (!result.ok) { flash(result.error, 'error'); return; }
    flash(`Points adjusted by ${pointsDelta > 0 ? '+' : ''}${pointsDelta}`, 'ok');
    pointsDelta = 0;
    onRefresh();
  }

  async function handleSvAdjust() {
    if (svDelta === 0) return;
    busy = true;
    try {
      const result = await adjustStoredValue(member.id, svDelta);
      if (!result.ok) {
        if (result.error === 'RISK_BLOCK') {
          if (!canOverrideRisk) { flash('Risk block — only an Administrator can override', 'error'); return; }
          riskFlags = result.riskFlags;
          riskBlacklisted = result.blacklisted;
          pendingRiskAction = async () => {
            const retry = await adjustStoredValue(member.id, svDelta, true);
            if (!retry.ok) { flash(retry.error, 'error'); return; }
            flash(`Stored value adjusted by $${svDelta} (admin override)`, 'ok');
            svDelta = 0;
            onRefresh();
          };
          riskModal = true;
          return;
        }
        flash(result.error, 'error');
        return;
      }
      flash(`Stored value adjusted by $${svDelta}`, 'ok');
      svDelta = 0;
      onRefresh();
    } finally { busy = false; }
  }

  async function handleIssueCoupon() {
    if (!newCouponExp) { flash('Enter expiration in MM/DD/YYYY', 'error'); return; }
    const result = await issueCoupon(member.id, newCouponValue, newCouponExp);
    if (!result.ok) { flash(result.error, 'error'); return; }
    flash(`Coupon $${newCouponValue} issued`, 'ok');
    coupons = await getCouponsForMember(member.id);
    newCouponExp = '';
  }

  async function handleRedeem(couponId) {
    const risk = await checkMemberRisk(member.id);
    if (risk.blocked) {
      if (!canOverrideRisk) { flash('Risk block — only an Administrator can override', 'error'); return; }
      riskFlags = risk.flags;
      riskBlacklisted = risk.blacklisted;
      pendingRiskAction = async () => {
        const result = await redeemCoupon(couponId, true);
        if (!result.ok) { flash(result.error, 'error'); return; }
        flash('Coupon redeemed (admin override)', 'ok');
        coupons = await getCouponsForMember(member.id);
        onRefresh();
      };
      riskModal = true;
      return;
    }
    const result = await redeemCoupon(couponId);
    if (!result.ok) { flash(result.error, 'error'); return; }
    flash('Coupon redeemed', 'ok');
    coupons = await getCouponsForMember(member.id);
    onRefresh();
  }

  function confirmRiskOverride() {
    riskModal = false;
    if (pendingRiskAction) pendingRiskAction();
    pendingRiskAction = null;
  }

  function cancelRiskOverride() {
    riskModal = false;
    pendingRiskAction = null;
  }
</script>

{#if member}
  <div class="drawer-overlay" onclick={onClose} role="presentation">
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <aside class="drawer" onclick={(e) => e.stopPropagation()} onkeydown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <header>
        <h2>{member.firstName} {member.lastName}</h2>
        <button class="close-btn" onclick={onClose}>&times;</button>
      </header>

      {#if msg}
        <div class="flash" class:flash-ok={msgType === 'ok'} class:flash-error={msgType === 'error'}>{msg}</div>
      {/if}

      {#if member.blacklisted || member.riskFlags.length > 0}
        <div class="risk-banner">
          {#if member.blacklisted}<span class="risk-tag black">Blacklisted</span>{/if}
          {#each member.riskFlags as f}<span class="risk-tag">{f}</span>{/each}
        </div>
      {/if}

      <section>
        <h3>Profile</h3>
        {#if editMode && canWrite}
          <div class="form-grid">
            <label>First Name <input bind:value={form.firstName} disabled={busy} /></label>
            <label>Last Name <input bind:value={form.lastName} disabled={busy} /></label>
            <label>DOB <input bind:value={form.dob} placeholder="MM/DD/YYYY" disabled={busy} /></label>
            <label>ID Type
              <select bind:value={form.idType} disabled={busy}>
                {#each ID_TYPES as t}<option>{t}</option>{/each}
              </select>
            </label>
            <label>Status
              <select bind:value={form.status} disabled={busy}>
                {#each STATUSES as s}<option>{s}</option>{/each}
              </select>
            </label>
            <label>ID Number <input bind:value={form.idNumber} placeholder="Leave blank to keep current ({member.idNumber ?? '—'})" disabled={busy} /></label>
          </div>
          <div class="btn-row">
            <button class="btn-primary" onclick={saveProfile} disabled={busy}>{busy ? 'Saving...' : 'Save'}</button>
            <button class="btn-ghost" onclick={() => editMode = false}>Cancel</button>
          </div>
        {:else}
          <dl class="detail-grid">
            <dt>Name</dt><dd>{member.firstName} {member.lastName}</dd>
            <dt>DOB</dt><dd>{member.dob ?? '—'}</dd>
            <dt>ID Type</dt><dd>{member.idType}</dd>
            <dt>Tier</dt><dd><span class="tier-badge tier-{member.tier.toLowerCase()}">{member.tier}</span></dd>
            <dt>Status</dt><dd class:inactive={member.status !== 'Active'}>{member.status}</dd>
            <dt>ID Number</dt><dd>{member.idNumber ?? '—'}</dd>
          </dl>
          {#if canWrite}
            <button class="btn-ghost" onclick={() => editMode = true}>Edit Profile</button>
          {/if}
        {/if}
      </section>

      {#if canChangeTier}
        <section>
          <h3>Tier Management</h3>
          <p class="meta">Current: <strong>{member.tier}</strong> &middot; {member.points} pts</p>
          <div class="btn-row">
            {#each TIERS as t}
              {#if t !== member.tier}
                <button class="btn-outline" onclick={() => handleTierChange(t)} disabled={busy}>{t}</button>
              {/if}
            {/each}
          </div>
        </section>
      {/if}

      {#if canAdjustBalance}
        <section>
          <h3>Balances</h3>
          <div class="balance-grid">
            <div class="balance-card">
              <div class="balance-label">Points</div>
              <div class="balance-value">{member.points}</div>
              <div class="adj-row">
                <input type="number" bind:value={pointsDelta} step="50" />
                <button class="btn-sm" onclick={handlePointsAdjust}>Adjust</button>
              </div>
            </div>
            <div class="balance-card">
              <div class="balance-label">Stored Value</div>
              <div class="balance-value">${(member.storedValue ?? 0).toFixed(2)}</div>
              <div class="adj-row">
                <input type="number" bind:value={svDelta} step="5" />
                <button class="btn-sm" onclick={handleSvAdjust} disabled={busy}>Adjust</button>
              </div>
            </div>
          </div>
        </section>
      {/if}

      <section>
        <h3>Coupons</h3>
        {#if canIssueCoupon}
          <div class="coupon-issue">
            <select bind:value={newCouponValue}>
              {#each COUPON_VALUES as v}<option value={v}>${v}</option>{/each}
            </select>
            <input type="text" bind:value={newCouponExp} placeholder="MM/DD/YYYY" />
            <button class="btn-sm" onclick={handleIssueCoupon}>Issue</button>
          </div>
        {/if}

        {#if coupons.length === 0}
          <p class="meta">No coupons.</p>
        {:else}
          <div class="coupon-list">
            {#each coupons as c}
              <div class="coupon-row" class:redeemed={c.redeemed}>
                <span class="coupon-val">${c.value}</span>
                <span class="coupon-exp">Exp: {c.expiration}</span>
                {#if c.redeemed}
                  <span class="coupon-status">Redeemed {c.redeemedAt}</span>
                {:else if canRedeemCoupon}
                  <button class="btn-sm btn-redeem" onclick={() => handleRedeem(c.id)}>Redeem</button>
                {:else}
                  <span class="coupon-status">Active</span>
                {/if}
              </div>
            {/each}
          </div>
        {/if}
      </section>
    </aside>
  </div>
{/if}

<RiskOverrideModal
  visible={riskModal}
  flags={riskFlags}
  blacklisted={riskBlacklisted}
  onConfirm={confirmRiskOverride}
  onCancel={cancelRiskOverride}
/>

<style>
  .drawer-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.3); z-index: 500; display: flex; justify-content: flex-end; }
  .drawer { width: 520px; max-width: 100vw; background: #fff; height: 100vh; overflow-y: auto; box-shadow: -4px 0 24px rgba(0,0,0,0.12); padding: 1.5rem; box-sizing: border-box; }
  header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem; }
  header h2 { margin: 0; font-size: 1.2rem; }
  .close-btn { background: none; border: none; font-size: 1.5rem; cursor: pointer; color: #64748b; line-height: 1; }
  .flash { padding: 0.5rem 0.75rem; border-radius: 6px; font-size: 0.85rem; margin-bottom: 0.75rem; background: #f0f9ff; color: #0369a1; border: 1px solid #bae6fd; }
  .flash-ok { background: #f0fdf4; color: #15803d; border-color: #bbf7d0; }
  .flash-error { background: #fef2f2; color: #dc2626; border-color: #fecaca; }
  .risk-banner { display: flex; gap: 0.4rem; flex-wrap: wrap; margin-bottom: 0.75rem; }
  .risk-tag { background: #fee2e2; color: #dc2626; padding: 0.2rem 0.5rem; border-radius: 4px; font-size: 0.75rem; font-weight: 600; }
  .risk-tag.black { background: #1e293b; color: #fff; }
  section { border-top: 1px solid #e2e8f0; padding: 1rem 0; }
  h3 { margin: 0 0 0.5rem; font-size: 0.95rem; color: #1e293b; }
  .detail-grid { display: grid; grid-template-columns: 100px 1fr; gap: 0.3rem 0.75rem; margin-bottom: 0.5rem; }
  dt { font-weight: 600; font-size: 0.82rem; color: #475569; }
  dd { margin: 0; font-size: 0.9rem; }
  .inactive { color: #ef4444; }
  .form-grid { display: flex; flex-direction: column; gap: 0.5rem; margin-bottom: 0.75rem; }
  .form-grid label { font-size: 0.82rem; color: #475569; font-weight: 500; }
  .form-grid input, .form-grid select { display: block; width: 100%; padding: 0.45rem 0.6rem; border: 1px solid #cbd5e1; border-radius: 5px; font-size: 0.9rem; margin-top: 0.15rem; box-sizing: border-box; }
  .tier-badge { display: inline-block; padding: 0.15rem 0.5rem; border-radius: 4px; font-size: 0.8rem; font-weight: 600; }
  .tier-standard { background: #e2e8f0; color: #334155; }
  .tier-plus { background: #dbeafe; color: #1e40af; }
  .tier-premium { background: #fef3c7; color: #92400e; }
  .meta { font-size: 0.85rem; color: #64748b; margin: 0.25rem 0; }
  .balance-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; }
  .balance-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 0.75rem; }
  .balance-label { font-size: 0.8rem; color: #64748b; }
  .balance-value { font-size: 1.4rem; font-weight: 700; color: #1e293b; margin: 0.25rem 0; }
  .adj-row { display: flex; gap: 0.4rem; margin-top: 0.4rem; }
  .adj-row input { flex: 1; padding: 0.35rem 0.5rem; border: 1px solid #cbd5e1; border-radius: 5px; font-size: 0.85rem; width: 60px; }
  .btn-row { display: flex; gap: 0.5rem; margin-top: 0.5rem; }
  .btn-primary { padding: 0.45rem 0.9rem; background: #3b82f6; color: #fff; border: none; border-radius: 6px; cursor: pointer; font-size: 0.85rem; font-weight: 600; }
  .btn-primary:hover { background: #2563eb; }
  .btn-primary:disabled { opacity: 0.7; cursor: not-allowed; }
  .btn-ghost { padding: 0.45rem 0.9rem; background: transparent; color: #3b82f6; border: 1px solid #3b82f6; border-radius: 6px; cursor: pointer; font-size: 0.85rem; }
  .btn-outline { padding: 0.4rem 0.75rem; background: #fff; border: 1px solid #cbd5e1; border-radius: 6px; cursor: pointer; font-size: 0.82rem; }
  .btn-outline:hover { border-color: #3b82f6; color: #3b82f6; }
  .btn-sm { padding: 0.35rem 0.65rem; background: #3b82f6; color: #fff; border: none; border-radius: 5px; cursor: pointer; font-size: 0.82rem; white-space: nowrap; }
  .btn-sm:hover { background: #2563eb; }
  .btn-redeem { background: #059669; }
  .btn-redeem:hover { background: #047857; }
  .coupon-issue { display: flex; gap: 0.4rem; margin-bottom: 0.75rem; flex-wrap: wrap; }
  .coupon-issue select, .coupon-issue input { padding: 0.35rem 0.5rem; border: 1px solid #cbd5e1; border-radius: 5px; font-size: 0.85rem; }
  .coupon-issue input { flex: 1; min-width: 120px; }
  .coupon-list { display: flex; flex-direction: column; gap: 0.35rem; }
  .coupon-row { display: flex; align-items: center; gap: 0.75rem; padding: 0.5rem 0.65rem; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; font-size: 0.85rem; }
  .coupon-row.redeemed { opacity: 0.55; }
  .coupon-val { font-weight: 700; min-width: 36px; }
  .coupon-exp { color: #64748b; flex: 1; }
  .coupon-status { font-size: 0.8rem; color: #94a3b8; }
</style>
