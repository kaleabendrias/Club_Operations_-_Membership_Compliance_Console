/**
 * Domain rules: Operations center — check-ins, certifications.
 * Pure functions — no I/O.
 */

export const CHECKIN_STATUS = Object.freeze({ ON_TIME: 'on-time', LATE: 'late', MISSED: 'missed' });

export function computeCheckinStatus(eventStartTime, checkInTime, lateMinutes = 10, missedMinutes = 15) {
  if (!checkInTime) return CHECKIN_STATUS.MISSED;
  const diff = timeToMinutes(checkInTime) - timeToMinutes(eventStartTime);
  if (diff > missedMinutes) return CHECKIN_STATUS.MISSED;
  if (diff > lateMinutes) return CHECKIN_STATUS.LATE;
  return CHECKIN_STATUS.ON_TIME;
}

function timeToMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function canCheckIn(existingCheckins, memberId, eventId, maxPerClass = 1) {
  const count = existingCheckins.filter(
    (c) => c.memberId === memberId && c.eventId === eventId
  ).length;
  if (count >= maxPerClass) {
    return { ok: false, error: `Max ${maxPerClass} check-in(s) per class already recorded` };
  }
  return { ok: true, error: null };
}

export function renderNotificationTemplate(template, data) {
  let result = template;
  for (const [key, value] of Object.entries(data)) {
    result = result.replaceAll(`{{${key}}}`, value ?? '');
  }
  return result;
}

export const NOTIFICATION_TEMPLATES = Object.freeze({
  checkinConfirm: 'Member {{memberName}} checked in to {{eventName}} at {{time}} — Status: {{status}}',
  missedAlert: 'MISSED: {{memberName}} did not check in to {{eventName}} ({{date}} {{startTime}})',
  certStepApproved: 'Certification "{{certName}}" step "{{stepName}}" approved by {{approverName}}',
  certCompleted: 'Certification "{{certName}}" for {{memberName}} is now COMPLETE',
});

export const CERT_STEP_STATUSES = Object.freeze(['pending', 'approved', 'rejected']);

export function canApproveStep(step) {
  if (step.status !== 'pending') return { ok: false, error: `Step is already ${step.status}` };
  return { ok: true, error: null };
}

export function isCertificationComplete(steps) {
  return steps.every((s) => s.status === 'approved');
}

export function buildTraceEntry(action, userId, detail) {
  return Object.freeze({
    action,
    by: userId,
    at: new Date().toLocaleString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
    detail,
  });
}
