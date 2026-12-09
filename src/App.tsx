import { useEffect, useState } from 'react';
import {
  BookOpenCheck,
  CalendarDays,
  ExternalLink,
  LogOut,
  Menu,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type {
  AnnualPlanItem,
  AppDatabase,
  AttendanceRecord,
  MaarifActivityPlan,
  ScheduleSlot,
  Student,
} from './types.ts';
import { PortalEntry, type LiveActivitySummary } from './components/PortalEntry.tsx';
import { ScheduleModule } from './components/ScheduleModule.tsx';
import { AnnualPlanModule } from './components/AnnualPlanModule.tsx';
import { StudentAttendanceModule } from './components/StudentAttendanceModule.tsx';
import { MaarifPlannerModule } from './components/MaarifPlannerModule.tsx';
import { InteractiveArena } from './components/InteractiveArena.tsx';
import {
  getOfflineDatabase,
  getOfflineLiveActivities,
  isApiUnavailableResponse,
  OFFLINE_TOKEN,
  offlineAddPlan,
  offlineAddSlot,
  offlineAddStudent,
  offlineDeleteActivity,
  offlineDeleteSlot,
  offlineDeleteStudent,
  offlineSaveAttendance,
  offlineToggleLive,
  offlineUpdatePlan,
} from './utils/offlineFallback.ts';

type WorkspaceTab = 'schedule' | 'annual' | 'attendance' | 'maarif';

const STORAGE_TOKEN_KEY = 'maarif_teacher_token';

function safeStorageGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage restriction in sandboxed iframes
  }
}

function safeStorageRemove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage restriction in sandboxed iframes
  }
}

const TAB_TITLES: Record<WorkspaceTab, string> = {
  schedule: 'Haftalık Ders Programı',
  annual: 'Yıllık Plan ve Öğrenme Çıktıları',
  attendance: 'Öğrenci Listesi ve Devamsızlık Takibi',
  maarif: 'Türkiye Yüzyılı Maarif Modeli Etkinlik Stüdyosu',
};

export default function App() {
  const [authToken, setAuthToken] = useState<string | null>(() => safeStorageGet(STORAGE_TOKEN_KEY));
  const [workspace, setWorkspace] = useState<AppDatabase | null>(null);
  const [isLoadingWorkspace, setIsLoadingWorkspace] = useState<boolean>(() => Boolean(safeStorageGet(STORAGE_TOKEN_KEY)));
  const [liveActivities, setLiveActivities] = useState<LiveActivitySummary[]>([]);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('schedule');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Student join code route state (either from URL ?kod=... or button click)
  const [activeStudentCode, setActiveStudentCode] = useState<string | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('kod');
      return code ? code.trim().toUpperCase() : null;
    } catch {
      return null;
    }
  });
  const [isPreviewFromTeacher, setIsPreviewFromTeacher] = useState(false);

  // Cross-module navigation context
  const [attendancePrefill, setAttendancePrefill] = useState<{
    className: string;
    period: number;
    subject: string;
  }>({ className: '5/A', period: 1, subject: 'Fen Bilimleri' });
  const [maarifPrefillPlan, setMaarifPrefillPlan] = useState<AnnualPlanItem | null>(null);

  async function fetchLiveActivities() {
    try {
      const res = await fetch('/api/public/live-activities');
      if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
        const data = (await res.json()) as LiveActivitySummary[];
        if (Array.isArray(data)) {
          setLiveActivities(data);
          return;
        }
      }
      if (isApiUnavailableResponse(res)) {
        setLiveActivities(getOfflineLiveActivities());
      }
    } catch {
      setLiveActivities(getOfflineLiveActivities());
    }
  }

  async function fetchWorkspace(token: string) {
    setIsLoadingWorkspace(true);
    if (token === OFFLINE_TOKEN) {
      setWorkspace(getOfflineDatabase());
      setIsLoadingWorkspace(false);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch('/api/teacher/workspace', {
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
      });
      if (res.status === 401) {
        safeStorageRemove(STORAGE_TOKEN_KEY);
        setAuthToken(null);
        setWorkspace(null);
        return;
      }
      if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
        const data = (await res.json()) as AppDatabase;
        setWorkspace(data);
      } else if (isApiUnavailableResponse(res)) {
        setWorkspace(getOfflineDatabase());
      } else {
        safeStorageRemove(STORAGE_TOKEN_KEY);
        setAuthToken(null);
        setWorkspace(null);
      }
    } catch {
      safeStorageRemove(STORAGE_TOKEN_KEY);
      setAuthToken(null);
      setWorkspace(null);
    } finally {
      window.clearTimeout(timer);
      setIsLoadingWorkspace(false);
    }
  }

  useEffect(() => {
    fetchLiveActivities();
  }, []);

  useEffect(() => {
    if (authToken) {
      fetchWorkspace(authToken);
    } else {
      setIsLoadingWorkspace(false);
    }
  }, [authToken]);

  function handleTeacherLoginSuccess(token: string) {
    safeStorageSet(STORAGE_TOKEN_KEY, token);
    setAuthToken(token);
  }

  async function handleLogout() {
    if (authToken) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      }).catch(() => {});
    }
    safeStorageRemove(STORAGE_TOKEN_KEY);
    setAuthToken(null);
    setWorkspace(null);
  }

  // --- API MUTATION HELPERS ---
  async function handleAddSlot(slot: Omit<ScheduleSlot, 'id'>) {
    if (!authToken) return;
    if (authToken === OFFLINE_TOKEN) {
      const created = offlineAddSlot(slot);
      setWorkspace((prev) => (prev ? { ...prev, schedule: [...prev.schedule, created] } : prev));
      return;
    }
    const res = await fetch('/api/teacher/schedule', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(slot),
    });
    if (res.ok) {
      const created = (await res.json()) as ScheduleSlot;
      setWorkspace((prev) => (prev ? { ...prev, schedule: [...prev.schedule, created] } : prev));
    }
  }

  async function handleDeleteSlot(id: string) {
    if (!authToken) return;
    if (authToken === OFFLINE_TOKEN) {
      offlineDeleteSlot(id);
      setWorkspace((prev) =>
        prev ? { ...prev, schedule: prev.schedule.filter((s) => s.id !== id) } : prev
      );
      return;
    }
    const res = await fetch(`/api/teacher/schedule/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      setWorkspace((prev) =>
        prev ? { ...prev, schedule: prev.schedule.filter((s) => s.id !== id) } : prev
      );
    }
  }

  async function handleUpdatePlan(id: string, patch: Partial<AnnualPlanItem>) {
    if (!authToken) return;
    if (authToken === OFFLINE_TOKEN) {
      const updated = offlineUpdatePlan(id, patch);
      if (updated) {
        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                annualPlan: prev.annualPlan.map((p) => (p.id === id ? updated : p)),
              }
            : prev
        );
      }
      return;
    }
    const res = await fetch(`/api/teacher/annual-plan/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const updated = (await res.json()) as AnnualPlanItem;
      setWorkspace((prev) =>
        prev
          ? {
              ...prev,
              annualPlan: prev.annualPlan.map((p) => (p.id === id ? updated : p)),
            }
          : prev
      );
    }
  }

  async function handleAddPlan(item: Partial<AnnualPlanItem>) {
    if (!authToken) return;
    if (authToken === OFFLINE_TOKEN) {
      const created = offlineAddPlan(item);
      setWorkspace((prev) =>
        prev ? { ...prev, annualPlan: [...prev.annualPlan, created] } : prev
      );
      return;
    }
    const res = await fetch('/api/teacher/annual-plan', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(item),
    });
    if (res.ok) {
      const created = (await res.json()) as AnnualPlanItem;
      setWorkspace((prev) =>
        prev ? { ...prev, annualPlan: [...prev.annualPlan, created] } : prev
      );
    }
  }

  async function handleAddStudent(stu: Partial<Student>) {
    if (!authToken) return;
    if (authToken === OFFLINE_TOKEN) {
      const created = offlineAddStudent(stu);
      setWorkspace((prev) => (prev ? { ...prev, students: [...prev.students, created] } : prev));
      return;
    }
    const res = await fetch('/api/teacher/students', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(stu),
    });
    if (res.ok) {
      const created = (await res.json()) as Student;
      setWorkspace((prev) => (prev ? { ...prev, students: [...prev.students, created] } : prev));
    }
  }

  async function handleDeleteStudent(id: string) {
    if (!authToken) return;
    if (authToken === OFFLINE_TOKEN) {
      offlineDeleteStudent(id);
      setWorkspace((prev) =>
        prev ? { ...prev, students: prev.students.filter((s) => s.id !== id) } : prev
      );
      return;
    }
    const res = await fetch(`/api/teacher/students/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      setWorkspace((prev) =>
        prev ? { ...prev, students: prev.students.filter((s) => s.id !== id) } : prev
      );
    }
  }

  async function handleSaveAttendance(rec: Omit<AttendanceRecord, 'id' | 'updatedAt'>) {
    if (!authToken) return;
    if (authToken === OFFLINE_TOKEN) {
      const saved = offlineSaveAttendance(rec);
      setWorkspace((prev) => {
        if (!prev) return prev;
        const exists = prev.attendance.some((a) => a.id === saved.id);
        return {
          ...prev,
          attendance: exists
            ? prev.attendance.map((a) => (a.id === saved.id ? saved : a))
            : [saved, ...prev.attendance],
        };
      });
      return;
    }
    const res = await fetch('/api/teacher/attendance', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(rec),
    });
    if (res.ok) {
      const saved = (await res.json()) as AttendanceRecord;
      setWorkspace((prev) => {
        if (!prev) return prev;
        const exists = prev.attendance.some((a) => a.id === saved.id);
        return {
          ...prev,
          attendance: exists
            ? prev.attendance.map((a) => (a.id === saved.id ? saved : a))
            : [saved, ...prev.attendance],
        };
      });
    }
  }

  async function handleToggleLive(id: string, isLive: boolean) {
    if (!authToken) return;
    if (authToken === OFFLINE_TOKEN) {
      const updated = offlineToggleLive(id, isLive);
      if (updated) {
        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                activities: prev.activities.map((a) => (a.id === id ? updated : a)),
              }
            : prev
        );
        fetchLiveActivities();
      }
      return;
    }
    const res = await fetch(`/api/teacher/activities/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ isLive }),
    });
    if (res.ok) {
      const updated = (await res.json()) as MaarifActivityPlan;
      setWorkspace((prev) =>
        prev
          ? {
              ...prev,
              activities: prev.activities.map((a) => (a.id === id ? updated : a)),
            }
          : prev
      );
      fetchLiveActivities();
    }
  }

  async function handleDeleteActivity(id: string) {
    if (!authToken) return;
    if (authToken === OFFLINE_TOKEN) {
      offlineDeleteActivity(id);
      setWorkspace((prev) =>
        prev
          ? {
              ...prev,
              activities: prev.activities.filter((a) => a.id !== id),
              submissions: prev.submissions.filter((s) => s.activityId !== id),
            }
          : prev
      );
      fetchLiveActivities();
      return;
    }
    const res = await fetch(`/api/teacher/activities/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      setWorkspace((prev) =>
        prev
          ? {
              ...prev,
              activities: prev.activities.filter((a) => a.id !== id),
              submissions: prev.submissions.filter((s) => s.activityId !== id),
            }
          : prev
      );
      fetchLiveActivities();
    }
  }

  // --- VIEW ROUTING ---
  // 1. Active Student Interactive Arena View
  if (activeStudentCode) {
    return (
      <InteractiveArena
        joinCode={activeStudentCode}
        isTeacherPreview={isPreviewFromTeacher}
        onExit={() => {
          setActiveStudentCode(null);
          setIsPreviewFromTeacher(false);
          try {
            if (window.location.search.includes('kod=')) {
              window.history.replaceState({}, '', window.location.pathname);
            }
          } catch {
            // Ignore history error in restricted contexts
          }
          if (authToken) {
            fetchWorkspace(authToken);
          }
          fetchLiveActivities();
        }}
        onSubmissionSuccess={() => {
          if (authToken) {
            fetchWorkspace(authToken);
          }
          fetchLiveActivities();
        }}
      />
    );
  }

  // 2. Loading Teacher Session
  if (authToken && isLoadingWorkspace && !workspace) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl px-8 py-6 text-center space-y-2">
          <div className="font-display text-lg font-bold text-slate-900">Maarif Akademi</div>
          <div className="text-xs text-slate-500">Öğretmen çalışma alanı yükleniyor...</div>
        </div>
      </div>
    );
  }

  // 3. Unauthenticated Entry Portal (Teacher Login + Student Join Portal)
  if (!authToken || !workspace) {
    return (
      <PortalEntry
        liveActivities={liveActivities}
        onTeacherLoginSuccess={handleTeacherLoginSuccess}
        onJoinActivity={(code) => {
          setIsPreviewFromTeacher(false);
          setActiveStudentCode(code);
        }}
      />
    );
  }

  // 3. Authenticated Teacher Workspace (Sidebar + Header + Content)
  const navItems: { id: WorkspaceTab; label: string; icon: typeof CalendarDays }[] = [
    { id: 'schedule', label: 'Ders Programı', icon: CalendarDays },
    { id: 'annual', label: 'Yıllık Plan & Kazanımlar', icon: BookOpenCheck },
    { id: 'attendance', label: 'Öğrenci & Devamsızlık', icon: Users },
    { id: 'maarif', label: 'Maarif Etkinlik Stüdyosu', icon: Sparkles },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Sidebar (Desktop) */}
      <aside className="hidden lg:flex w-64 bg-white border-r border-slate-200 flex-col justify-between shrink-0 no-print">
        <div>
          <div className="h-16 px-6 flex items-center border-b border-slate-200">
            <span className="font-display text-lg font-bold tracking-tight text-slate-900">
              Maarif Akademi
            </span>
          </div>

          <nav className="p-4 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors text-left cursor-pointer ${
                    active
                      ? 'bg-blue-50 text-blue-800 font-semibold'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Teacher Profile Footer */}
        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="flex items-center gap-3">
            <img
              src="/src/assets/images/avatar_teacher_meryem_1796804674049.jpg"
              alt={workspace.teacher.fullName}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
            />
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate">
                {workspace.teacher.fullName}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {workspace.teacher.schoolName}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full py-2 px-3 text-xs font-semibold text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors flex items-center gap-2 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Güvenli Çıkış Yap
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[80vw] bg-white h-full flex flex-col justify-between p-4 z-10">
            <div>
              <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-200">
                <span className="font-display text-lg font-bold text-slate-900">Maarif Akademi</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 text-slate-500"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg text-left ${
                        active ? 'bg-blue-50 text-blue-800 font-semibold' : 'text-slate-600'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full py-2.5 px-3 text-xs font-semibold text-red-700 bg-red-50 rounded-lg flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              Çıkış Yap
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-[11px] text-slate-500 hidden sm:block">
                {workspace.teacher.academicYear} &middot; {workspace.teacher.branch}
              </div>
              <h1 className="font-display text-base sm:text-lg font-bold text-slate-900 truncate">
                {TAB_TITLES[activeTab]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const firstLive = workspace.activities.find((a) => a.isLive);
                if (firstLive) {
                  setIsPreviewFromTeacher(true);
                  setActiveStudentCode(firstLive.joinCode);
                } else {
                  setActiveTab('maarif');
                }
              }}
              className="px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Öğrenci Etkileşim Ekranı
            </button>
          </div>
        </header>

        {/* Active Module Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'schedule' && (
            <ScheduleModule
              schedule={workspace.schedule}
              annualPlan={workspace.annualPlan}
              onAddSlot={handleAddSlot}
              onDeleteSlot={handleDeleteSlot}
              onGoToAttendance={(className, period, subject) => {
                setAttendancePrefill({ className, period, subject });
                setActiveTab('attendance');
              }}
              onGoToMaarifWithPlan={(plan) => {
                setMaarifPrefillPlan(plan);
                setActiveTab('maarif');
              }}
            />
          )}

          {activeTab === 'annual' && (
            <AnnualPlanModule
              annualPlan={workspace.annualPlan}
              onUpdatePlan={handleUpdatePlan}
              onAddPlan={handleAddPlan}
              onPrepareMaarifActivity={(plan) => {
                setMaarifPrefillPlan(plan);
                setActiveTab('maarif');
              }}
            />
          )}

          {activeTab === 'attendance' && (
            <StudentAttendanceModule
              students={workspace.students}
              attendance={workspace.attendance}
              initialClass={attendancePrefill.className}
              initialPeriod={attendancePrefill.period}
              initialSubject={attendancePrefill.subject}
              onAddStudent={handleAddStudent}
              onDeleteStudent={handleDeleteStudent}
              onSaveAttendance={handleSaveAttendance}
            />
          )}

          {activeTab === 'maarif' && (
            <MaarifPlannerModule
              activities={workspace.activities}
              submissions={workspace.submissions}
              prefillPlan={maarifPrefillPlan}
              authToken={authToken}
              onClearPrefill={() => setMaarifPrefillPlan(null)}
              onActivityCreated={(act) => {
                setWorkspace((prev) =>
                  prev ? { ...prev, activities: [act, ...prev.activities] } : prev
                );
                fetchLiveActivities();
              }}
              onToggleLive={handleToggleLive}
              onDeleteActivity={handleDeleteActivity}
              onLaunchStudentPreview={(code) => {
                setIsPreviewFromTeacher(true);
                setActiveStudentCode(code);
              }}
            />
          )}
        </main>
      </div>
    </div>
  );
}
