/**
 * Domain rules: Configurable member leaderboard.
 * Pure functions — no I/O.
 */

/**
 * Compute a ranked leaderboard from member and check-in data.
 * @param {object[]} members
 * @param {object[]} checkins
 * @param {object}   rules   - { metric: 'points'|'attendance', limit: number, minAttendance: number }
 */
export function computeLeaderboard(members, checkins, rules = {}) {
  const { metric = 'points', limit = 10, minAttendance = 0 } = rules;

  const rows = members.map((m) => {
    const memberCheckins = checkins.filter((c) => c.memberId === m.id);
    const onTimeCount = memberCheckins.filter((c) => c.status === 'on-time').length;
    const totalCount = memberCheckins.length;
    const score = metric === 'attendance' ? onTimeCount : (m.points ?? 0);
    return {
      memberId: m.id,
      memberName: `${m.firstName} ${m.lastName}`,
      score,
      totalCheckins: totalCount,
      onTimeCheckins: onTimeCount,
      tier: m.tier,
    };
  });

  return rows
    .filter((r) => r.totalCheckins >= minAttendance)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

export const DEFAULT_LEADERBOARD_RULES = Object.freeze({
  metric: 'points',
  limit: 10,
  minAttendance: 0,
});
