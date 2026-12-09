import { createInitialDatabase } from '../data/seedClient.ts';
import type {
  AnnualPlanItem,
  AppDatabase,
  AttendanceRecord,
  MaarifActivityPlan,
  ScheduleSlot,
  Student,
  StudentSubmission,
} from '../types.ts';

const OFFLINE_DB_KEY = 'maarif_offline_db_v1';
export const OFFLINE_TOKEN = 'offline-meryem-token';

export function isApiUnavailableResponse(res: Response): boolean {
  const ct = res.headers.get('content-type') || '';
  if (res.status === 404 || res.status === 405) return true;
  if (!ct.includes('application/json') && (res.ok || res.status >= 400)) return true;
  return false;
}

export function getOfflineDatabase(): AppDatabase {
  try {
    const raw = window.localStorage.getItem(OFFLINE_DB_KEY);
    if (raw) {
      return JSON.parse(raw) as AppDatabase;
    }
  } catch {
    // Ignore storage access restriction
  }
  const initial = createInitialDatabase();
  saveOfflineDatabase(initial);
  return initial;
}

export function saveOfflineDatabase(db: AppDatabase): void {
  try {
    window.localStorage.setItem(OFFLINE_DB_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage access restriction
  }
}

export function offlineTeacherLogin(username: string, password: string): {
  ok: boolean;
  token?: string;
  teacher?: AppDatabase['teacher'];
  error?: string;
} {
  const cleanUser = username.trim().toLowerCase();
  const cleanPass = password.trim();
  if (cleanUser === 'meryem' && cleanPass === '123') {
    const db = getOfflineDatabase();
    return { ok: true, token: OFFLINE_TOKEN, teacher: db.teacher };
  }
  return {
    ok: false,
    error: 'Kullanıcı adı veya şifre hatalı. (Örnek giriş: meryem / 123)',
  };
}

export function getOfflineLiveActivities() {
  const db = getOfflineDatabase();
  return db.activities
    .filter((a) => a.isLive)
    .map((a) => ({
      id: a.id,
      joinCode: a.joinCode,
      title: a.title,
      grade: a.grade,
      subject: a.subject,
      outcomeCode: a.outcomeCode,
      interactiveType: a.interactiveType,
      durationMinutes: a.durationMinutes,
      participantCount: db.submissions.filter((s) => s.activityId === a.id).length,
    }));
}

export function getOfflineActivityByCode(code: string): {
  activity: MaarifActivityPlan;
  submissions: StudentSubmission[];
  closed?: boolean;
} | null {
  const db = getOfflineDatabase();
  const act = db.activities.find((a) => a.joinCode.toUpperCase() === code.trim().toUpperCase());
  if (!act) return null;
  if (!act.isLive) {
    return { activity: act, submissions: [], closed: true };
  }
  return {
    activity: act,
    submissions: db.submissions.filter((s) => s.activityId === act.id),
  };
}

export function offlineSubmitParticipation(
  code: string,
  payload: Partial<StudentSubmission>
): StudentSubmission | null {
  const db = getOfflineDatabase();
  const act = db.activities.find((a) => a.joinCode.toUpperCase() === code.trim().toUpperCase());
  if (!act || !act.isLive) return null;
  const submission: StudentSubmission = {
    id: `sub-${Date.now()}`,
    activityId: act.id,
    joinCode: act.joinCode,
    studentName: (payload.studentName || 'Öğrenci').trim(),
    studentNumber: (payload.studentNumber || '-').trim(),
    className: (payload.className || '5/A').trim(),
    score: Number(payload.score ?? 0),
    maxScore: Number(payload.maxScore ?? 100),
    selectedOption: payload.selectedOption,
    justification: payload.justification,
    reflection: (payload.reflection || '').trim(),
    details: payload.details,
    submittedAt: new Date().toISOString(),
  };
  db.submissions.unshift(submission);
  saveOfflineDatabase(db);
  return submission;
}

export function offlineAddSlot(slot: Omit<ScheduleSlot, 'id'>): ScheduleSlot {
  const db = getOfflineDatabase();
  const created: ScheduleSlot = {
    id: `sch-${Date.now()}`,
    day: slot.day,
    period: Number(slot.period),
    timeRange: slot.timeRange || '08:30 - 09:10',
    className: slot.className.trim(),
    subject: slot.subject.trim(),
    room: (slot.room || 'Sınıf').trim(),
    linkedPlanId: slot.linkedPlanId,
  };
  db.schedule.push(created);
  saveOfflineDatabase(db);
  return created;
}

export function offlineDeleteSlot(id: string): void {
  const db = getOfflineDatabase();
  db.schedule = db.schedule.filter((s) => s.id !== id);
  saveOfflineDatabase(db);
}

export function offlineAddPlan(body: Partial<AnnualPlanItem>): AnnualPlanItem {
  const db = getOfflineDatabase();
  const created: AnnualPlanItem = {
    id: `plan-${Date.now()}`,
    week: Number(body.week || 1),
    dateRange: body.dateRange || '14 - 18 Aralık 2026',
    grade: body.grade || '5. Sınıf',
    subject: body.subject || 'Fen Bilimleri',
    unit: body.unit || '',
    outcomeCode: body.outcomeCode || `MRF.${Date.now().toString().slice(-3)}`,
    outcomeTitle: body.outcomeTitle || '',
    processComponents: body.processComponents?.length ? body.processComponents : ['Gözlem yapma', 'Çözümleme', 'Yansıtma'],
    conceptualSkills: body.conceptualSkills?.length ? body.conceptualSkills : ['Neden-sonuç ilişkisi kurma'],
    values: body.values?.length ? body.values : ['Sorumluluk', 'Merak'],
    literacySkills: body.literacySkills?.length ? body.literacySkills : ['Bilimsel Okuryazarlık'],
    differentiation: body.differentiation || {
      enrichment: 'Derinleştirme ve özgün problem kurma görevi verilir.',
      support: 'Görsel ve somut örneklerle kademeli rehberlik sağlanır.',
    },
    hours: Number(body.hours || 4),
    status: body.status || 'Planlandı',
    teacherNote: body.teacherNote,
  };
  db.annualPlan.push(created);
  saveOfflineDatabase(db);
  return created;
}

export function offlineUpdatePlan(id: string, patch: Partial<AnnualPlanItem>): AnnualPlanItem | null {
  const db = getOfflineDatabase();
  const idx = db.annualPlan.findIndex((p) => p.id === id);
  if (idx === -1) return null;
  db.annualPlan[idx] = { ...db.annualPlan[idx], ...patch };
  saveOfflineDatabase(db);
  return db.annualPlan[idx];
}

export function offlineAddStudent(body: Partial<Student>): Student {
  const db = getOfflineDatabase();
  const created: Student = {
    id: `stu-${Date.now()}`,
    schoolNumber: (body.schoolNumber || '').trim(),
    fullName: (body.fullName || '').trim(),
    className: (body.className || '5/A').trim(),
    guardianName: (body.guardianName || 'Veli Bilgisi').trim(),
    guardianPhone: (body.guardianPhone || '-').trim(),
    participationPoints: Number(body.participationPoints ?? 85),
    notes: body.notes?.trim(),
  };
  db.students.push(created);
  saveOfflineDatabase(db);
  return created;
}

export function offlineDeleteStudent(id: string): void {
  const db = getOfflineDatabase();
  db.students = db.students.filter((s) => s.id !== id);
  saveOfflineDatabase(db);
}

export function offlineSaveAttendance(rec: Omit<AttendanceRecord, 'id' | 'updatedAt'>): AttendanceRecord {
  const db = getOfflineDatabase();
  const period = Number(rec.period || 1);
  const idx = db.attendance.findIndex(
    (a) => a.date === rec.date && a.className === rec.className && a.period === period
  );
  const saved: AttendanceRecord = {
    id: idx >= 0 ? db.attendance[idx].id : `att-${Date.now()}`,
    date: rec.date,
    period,
    className: rec.className,
    subject: rec.subject || 'Fen Bilimleri',
    records: rec.records,
    updatedAt: new Date().toISOString(),
  };
  if (idx >= 0) {
    db.attendance[idx] = saved;
  } else {
    db.attendance.unshift(saved);
  }
  saveOfflineDatabase(db);
  return saved;
}

export function offlineToggleLive(id: string, isLive: boolean): MaarifActivityPlan | null {
  const db = getOfflineDatabase();
  const idx = db.activities.findIndex((a) => a.id === id);
  if (idx === -1) return null;
  db.activities[idx] = { ...db.activities[idx], isLive };
  saveOfflineDatabase(db);
  return db.activities[idx];
}

export function offlineDeleteActivity(id: string): void {
  const db = getOfflineDatabase();
  db.activities = db.activities.filter((a) => a.id !== id);
  db.submissions = db.submissions.filter((s) => s.activityId !== id);
  saveOfflineDatabase(db);
}
