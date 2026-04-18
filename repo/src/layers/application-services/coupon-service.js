/**
 * Application service: Coupon issuance and redemption.
 * Enforces one-time redemption lock, fixed values, risk controls.
 * Data stored in IndexedDB entity_store.
 */

import {
  createCoupon, validateCouponValue, validateExpiration, canRedeemCoupon,
  generateCouponId, formatDate, COUPON_VALUES,
} from '../domain-rules/coupon.js';
import { hasRiskBlock, createMember } from '../domain-rules/member.js';
import { createAuditEntry } from '../domain-rules/compliance.js';
import * as idb from '../persistence-adapters/indexeddb-adapter.js';
import * as auditLog from '../persistence-adapters/audit-log-adapter.js';
import { loadSeedCoupons, loadSeedMembers } from '../persistence-adapters/seed-loader.js';
import { authorize, authorizeWithLog, getSession } from './auth-service.js';

const COUPONS_KEY = 'coupons';
const MEMBERS_KEY = 'members';

async function ensureSeeded() {
  if ((await idb.loadEntity(COUPONS_KEY)) === null) {
    await idb.saveEntity(COUPONS_KEY, loadSeedCoupons());
  }
}

async function loadAll() {
  await ensureSeeded();
  return (await idb.loadEntity(COUPONS_KEY)) ?? [];
}

async function saveAll(coupons) {
  await idb.saveEntity(COUPONS_KEY, coupons);
}

async function loadMemberRaw(memberId) {
  const members = (await idb.loadEntity(MEMBERS_KEY)) ?? loadSeedMembers();
  return members.find((m) => m.id === memberId) ?? null;
}

/** Get all coupons for a member (scope-checked). */
export async function getCouponsForMember(memberId) {
  const memberRaw = await loadMemberRaw(memberId);
  if (!memberRaw) return [];
  const auth = authorize('member:read', memberRaw);
  if (!auth.allowed) {
    const s = getSession();
    if (s) await auditLog.appendEntry(createAuditEntry('auth:denied', s.userId, s.tenantId, `Denied member:read (getCouponsForMember) for member ${memberId}`));
    return [];
  }
  const all = await loadAll();
  return all
    .filter((c) => c.memberId === memberId)
    .map(createCoupon);
}

/** Issue a new coupon. */
export async function issueCoupon(memberId, value, expiration) {
  const memberRaw = await loadMemberRaw(memberId);
  if (!memberRaw) return { ok: false, error: 'Member not found' };

  const auth = await authorizeWithLog('coupon:issue', memberRaw);
  if (!auth.allowed) return { ok: false, error: auth.reason };

  const valCheck = validateCouponValue(value);
  if (!valCheck.ok) return { ok: false, error: valCheck.error };

  const expCheck = validateExpiration(expiration);
  if (!expCheck.ok) return { ok: false, error: expCheck.error };

  const session = getSession();
  const coupon = {
    id: generateCouponId(),
    tenantId: session.tenantId,
    memberId,
    value,
    expiration,
    redeemed: false,
    redeemedAt: null,
    redeemedBy: null,
    issuedBy: session.userId,
    issuedAt: formatDate(new Date()),
  };

  const all = await loadAll();
  all.push(coupon);
  await saveAll(all);
  return { ok: true, coupon: createCoupon(coupon), error: null };
}

/**
 * Redeem a coupon (one-time lock).
 * Blocked by member risk flags unless admin override.
 */
export async function redeemCoupon(couponId, adminOverride = false) {
  const all = await loadAll();
  const idx = all.findIndex((c) => c.id === couponId);
  if (idx === -1) return { ok: false, error: 'Coupon not found' };

  const coupon = all[idx];
  const memberRaw = await loadMemberRaw(coupon.memberId);
  if (!memberRaw) return { ok: false, error: 'Member not found' };

  const auth = await authorizeWithLog('coupon:redeem', memberRaw);
  if (!auth.allowed) return { ok: false, error: auth.reason };

  const member = createMember(memberRaw);
  if (hasRiskBlock(member)) {
    if (!adminOverride) {
      return {
        ok: false,
        error: 'RISK_BLOCK',
        riskFlags: [...member.riskFlags],
        blacklisted: member.blacklisted,
      };
    }
    const overrideAuth = authorize('risk:override', memberRaw);
    if (!overrideAuth.allowed) {
      const s = getSession();
      if (s) await auditLog.appendEntry(createAuditEntry(
        'auth:denied', s.userId, s.tenantId,
        `Denied risk:override (coupon redeem) for member ${coupon.memberId}`,
      ));
      return { ok: false, error: overrideAuth.reason };
    }
  }

  const canRedeem = canRedeemCoupon(createCoupon(coupon));
  if (!canRedeem.ok) return { ok: false, error: canRedeem.error };

  const session = getSession();
  all[idx].redeemed = true;
  all[idx].redeemedAt = formatDate(new Date());
  all[idx].redeemedBy = session.userId;
  await saveAll(all);

  return { ok: true, error: null };
}

/** Reset coupons to seed data. */
export async function resetCoupons() {
  await idb.saveEntity(COUPONS_KEY, loadSeedCoupons());
}

export { COUPON_VALUES };
