/**
 * Domain rules: Offline analytics — attendance metrics, data quality scoring.
 * Pure functions — no I/O.
 */

/**
 * Compute attendance metrics from check-in records.
 * Accepts filters: classId, memberId, dateStart, dateEnd.
 */
export function computeAttendanceMetrics(checkins, events, filters = {}) {
  let relevant = checkins;

  if (filters.memberId) {
    relevant = relevant.filter((c) => c.memberId === filters.memberId);
  }

  if (filters.classId) {
    const eventIds = events.filter((e) => e.classId === filters.classId).map((e) => e.id);
    relevant = relevant.filter((c) => eventIds.includes(c.eventId));
  }

  if (filters.dateStart || filters.dateEnd) {
    const eventDateMap = Object.fromEntries(events.map((e) => [e.id, e.date]));
    relevant = relevant.filter((c) => {
      const d = eventDateMap[c.eventId];
      if (!d) return false;
      if (filters.dateStart && d < filters.dateStart) return false;
      if (filters.dateEnd && d > filters.dateEnd) return false;
      return true;
    });
  }

  const total = relevant.length;
  const onTime = relevant.filter((c) => c.status === 'on-time').length;
  const late = relevant.filter((c) => c.status === 'late').length;
  const missed = relevant.filter((c) => c.status === 'missed').length;

  return Object.freeze({
    total,
    onTime,
    late,
    missed,
    onTimeRate: total > 0 ? Math.round((onTime / total) * 10000) / 100 : 0,
    lateRate: total > 0 ? Math.round((late / total) * 10000) / 100 : 0,
    missedRate: total > 0 ? Math.round((missed / total) * 10000) / 100 : 0,
  });
}

/**
 * Break down attendance by class.
 */
export function attendanceByClass(checkins, events) {
  const classIds = [...new Set(events.map((e) => e.classId))];
  return classIds.map((classId) => {
    const metrics = computeAttendanceMetrics(checkins, events, { classId });
    const ev = events.find((e) => e.classId === classId);
    return { classId, className: ev?.name ?? classId, ...metrics };
  });
}

/**
 * Break down attendance by member.
 */
export function attendanceByMember(checkins, events, members) {
  const memberIds = [...new Set(checkins.map((c) => c.memberId))];
  return memberIds.map((memberId) => {
    const metrics = computeAttendanceMetrics(checkins, events, { memberId });
    const m = members.find((mm) => mm.id === memberId);
    const name = m ? `${m.firstName} ${m.lastName}` : memberId;
    return { memberId, memberName: name, ...metrics };
  });
}

/**
 * Data quality scoring.
 * Returns scores 0-100 for completeness, consistency, duplication, timeliness
 * and a weighted composite.
 */
export function computeDataQuality(members, checkins, config) {
  const {
    completenessWeight = 0.3,
    consistencyWeight = 0.3,
    duplicationWeight = 0.2,
    timelinessWeight = 0.2,
  } = config || {};

  // Completeness: % of required member fields filled
  const requiredFields = ['firstName', 'lastName', 'dob', 'idType', 'tier', 'status'];
  let filledCount = 0;
  let totalChecks = members.length * requiredFields.length;
  for (const m of members) {
    for (const f of requiredFields) {
      if (m[f] !== null && m[f] !== undefined && m[f] !== '') filledCount++;
    }
  }
  const completeness = totalChecks > 0 ? Math.round((filledCount / totalChecks) * 100) : 100;

  // Consistency: % of members with valid tier/status combinations
  const validTiers = ['Standard', 'Plus', 'Premium'];
  const validStatuses = ['Active', 'Suspended', 'Expired'];
  let consistent = 0;
  for (const m of members) {
    if (validTiers.includes(m.tier) && validStatuses.includes(m.status)) consistent++;
  }
  const consistency = members.length > 0 ? Math.round((consistent / members.length) * 100) : 100;

  // Duplication: % of duplicate names
  const names = members.map((m) => `${m.firstName?.toLowerCase()} ${m.lastName?.toLowerCase()}`);
  const unique = new Set(names);
  const dupes = names.length - unique.size;
  const duplicationRate = names.length > 0 ? Math.round((dupes / names.length) * 10000) / 100 : 0;
  const duplicationScore = Math.max(0, 100 - duplicationRate * 10);

  // Timeliness: % of checkins that aren't missed
  const nonMissed = checkins.filter((c) => c.status !== 'missed').length;
  const timeliness = checkins.length > 0 ? Math.round((nonMissed / checkins.length) * 100) : 100;

  const composite = Math.round(
    completeness * completenessWeight +
    consistency * consistencyWeight +
    duplicationScore * duplicationWeight +
    timeliness * timelinessWeight
  );

  return Object.freeze({
    completeness,
    consistency,
    duplicationRate,
    duplicationScore,
    timeliness,
    composite,
  });
}

/**
 * Check threshold breaches — returns array of alert objects.
 */
export function checkThresholdBreaches(quality, thresholds) {
  const alerts = [];
  if (quality.duplicationRate > (thresholds?.duplicationThresholdPercent ?? 2)) {
    alerts.push({
      severity: 'warning',
      metric: 'duplicationRate',
      value: quality.duplicationRate,
      threshold: thresholds?.duplicationThresholdPercent ?? 2,
      message: `Duplication rate ${quality.duplicationRate}% exceeds ${thresholds?.duplicationThresholdPercent ?? 2}% threshold in the last 30 days`,
    });
  }
  if (quality.completeness < 80) {
    alerts.push({
      severity: 'warning',
      metric: 'completeness',
      value: quality.completeness,
      threshold: 80,
      message: `Data completeness ${quality.completeness}% is below 80% threshold`,
    });
  }
  if (quality.composite < 60) {
    alerts.push({
      severity: 'critical',
      metric: 'composite',
      value: quality.composite,
      threshold: 60,
      message: `Overall data quality score ${quality.composite} is critically low`,
    });
  }
  return alerts;
}

/**
 * Determine if non-essential features should be degraded.
 */
export function shouldDegrade(alerts, acknowledged) {
  if (acknowledged) return false;
  return alerts.some((a) => a.severity === 'warning' || a.severity === 'critical');
}

/**
 * Build CSV string from rows (array of objects).
 */
export function buildCsvString(rows, columns) {
  const header = columns.map((c) => c.label).join(',');
  const body = rows.map((r) =>
    columns.map((c) => {
      const val = r[c.key] ?? '';
      const str = String(val);
      return str.includes(',') || str.includes('"') || str.includes('\n')
        ? `"${str.replace(/"/g, '""')}"`
        : str;
    }).join(',')
  );
  return [header, ...body].join('\n');
}
