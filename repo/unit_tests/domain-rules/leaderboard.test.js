import { describe, it, expect } from 'vitest';
import { computeLeaderboard, DEFAULT_LEADERBOARD_RULES } from '../../src/layers/domain-rules/leaderboard.js';

const members = [
  { id: 'm1', firstName: 'Alice', lastName: 'A', tier: 'Standard', points: 300 },
  { id: 'm2', firstName: 'Bob',   lastName: 'B', tier: 'Plus',     points: 500 },
  { id: 'm3', firstName: 'Carol', lastName: 'C', tier: 'Premium',  points: 100 },
];

const checkins = [
  { memberId: 'm1', status: 'on-time' },
  { memberId: 'm1', status: 'on-time' },
  { memberId: 'm1', status: 'late' },
  { memberId: 'm2', status: 'on-time' },
  { memberId: 'm2', status: 'missed' },
  { memberId: 'm3', status: 'on-time' },
];

describe('computeLeaderboard', () => {
  it('ranks by points (default)', () => {
    const lb = computeLeaderboard(members, checkins);
    expect(lb[0].memberId).toBe('m2');
    expect(lb[0].rank).toBe(1);
    expect(lb[0].score).toBe(500);
  });

  it('ranks by attendance when metric=attendance', () => {
    const lb = computeLeaderboard(members, checkins, { metric: 'attendance' });
    expect(lb[0].memberId).toBe('m1');
    expect(lb[0].score).toBe(2);
  });

  it('respects limit', () => {
    const lb = computeLeaderboard(members, checkins, { limit: 2 });
    expect(lb.length).toBe(2);
  });

  it('respects minAttendance filter', () => {
    const lb = computeLeaderboard(members, checkins, { minAttendance: 3 });
    expect(lb.length).toBe(1);
    expect(lb[0].memberId).toBe('m1');
  });

  it('returns empty array when no members', () => {
    expect(computeLeaderboard([], [], {})).toEqual([]);
  });

  it('includes totalCheckins and onTimeCheckins', () => {
    const lb = computeLeaderboard(members, checkins);
    const m1 = lb.find((r) => r.memberId === 'm1');
    expect(m1.totalCheckins).toBe(3);
    expect(m1.onTimeCheckins).toBe(2);
  });

  it('members with no checkins have zero score when metric=attendance', () => {
    const lb = computeLeaderboard(
      [{ id: 'mx', firstName: 'X', lastName: 'Y', tier: 'Standard', points: 0 }],
      [],
      { metric: 'attendance' },
    );
    expect(lb[0].score).toBe(0);
  });

  it('DEFAULT_LEADERBOARD_RULES has expected shape', () => {
    expect(DEFAULT_LEADERBOARD_RULES.metric).toBe('points');
    expect(DEFAULT_LEADERBOARD_RULES.limit).toBe(10);
    expect(DEFAULT_LEADERBOARD_RULES.minAttendance).toBe(0);
  });
});
