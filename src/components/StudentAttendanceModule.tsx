import { useEffect, useState, type FormEvent } from 'react';
import { Check, Clock, Download, FileCheck2, Plus, Trash2, UserCheck, X } from 'lucide-react';
import type { AttendanceRecord, AttendanceStatus, Student } from '../types.ts';
import { exportAttendanceAsCsv } from '../utils/exportActivity.ts';

interface StudentAttendanceModuleProps {
  students: Student[];
  attendance: AttendanceRecord[];
  initialClass?: string;
  initialPeriod?: number;
  initialSubject?: string;
  onAddStudent: (stu: Partial<Student>) => Promise<void>;
  onDeleteStudent: (id: string) => Promise<void>;
  onSaveAttendance: (rec: Omit<AttendanceRecord, 'id' | 'updatedAt'>) => Promise<void>;
}

const ATTENDANCE_OPTIONS: { status: AttendanceStatus; label: string; style: string }[] = [
  { status: 'Var', label: 'Var', style: 'bg-emerald-50 text-emerald-800 border-emerald-300' },
  { status: 'Yok', label: 'Yok', style: 'bg-red-50 text-red-800 border-red-300' },
  { status: 'Geç', label: 'Geç', style: 'bg-amber-50 text-amber-800 border-amber-300' },
  { status: 'İzinli', label: 'İzinli', style: 'bg-slate-100 text-slate-800 border-slate-300' },
];

export function StudentAttendanceModule({
  students,
  attendance,
  initialClass = '5/A',
  initialPeriod = 1,
  initialSubject = 'Fen Bilimleri',
  onAddStudent,
  onDeleteStudent,
  onSaveAttendance,
}: StudentAttendanceModuleProps) {
  const [subTab, setSubTab] = useState<'rollcall' | 'roster'>('rollcall');
  const [selectedClass, setSelectedClass] = useState(initialClass);
  const [selectedDate, setSelectedDate] = useState('2026-12-09');
  const [selectedPeriod, setSelectedPeriod] = useState(initialPeriod);
  const [selectedSubject, setSelectedSubject] = useState(initialSubject);
  const [searchTerm, setSearchTerm] = useState('');

  const [draftStatuses, setDraftStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [savingAttendance, setSavingAttendance] = useState(false);

  // Add student state
  const [showAddStudent, setShowAddStudent] = useState(false);
  const [newSchoolNo, setNewSchoolNo] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newClassName, setNewClassName] = useState(selectedClass);
  const [newGuardianName, setNewGuardianName] = useState('');
  const [newGuardianPhone, setNewGuardianPhone] = useState('');

  const classList = Array.from(new Set(students.map((s) => s.className))).sort();
  const classStudents = students
    .filter((s) => s.className === selectedClass)
    .sort((a, b) => a.schoolNumber.localeCompare(b.schoolNumber));

  // Sync draftStatuses when date / class / period changes
  useEffect(() => {
    const existing = attendance.find(
      (a) => a.date === selectedDate && a.className === selectedClass && a.period === selectedPeriod
    );
    const next: Record<string, AttendanceStatus> = {};
    for (const s of classStudents) {
      next[s.id] = existing?.records[s.id] || 'Var';
    }
    setDraftStatuses(next);
    setSaveMessage(null);
  }, [selectedDate, selectedClass, selectedPeriod, students, attendance]);

  function markAllPresent() {
    const next: Record<string, AttendanceStatus> = {};
    for (const s of classStudents) {
      next[s.id] = 'Var';
    }
    setDraftStatuses(next);
  }

  async function handleSaveRollCall() {
    setSavingAttendance(true);
    setSaveMessage(null);
    try {
      await onSaveAttendance({
        date: selectedDate,
        period: selectedPeriod,
        className: selectedClass,
        subject: selectedSubject,
        records: draftStatuses,
      });
      setSaveMessage(`${selectedClass} şubesi ${selectedPeriod}. ders yoklaması kaydedildi.`);
    } finally {
      setSavingAttendance(false);
    }
  }

  async function handleCreateStudent(e: FormEvent) {
    e.preventDefault();
    await onAddStudent({
      schoolNumber: newSchoolNo,
      fullName: newFullName,
      className: newClassName,
      guardianName: newGuardianName,
      guardianPhone: newGuardianPhone,
    });
    setNewSchoolNo('');
    setNewFullName('');
    setNewGuardianName('');
    setNewGuardianPhone('');
    setShowAddStudent(false);
  }

  // Compute student attendance statistics across all saved records
  function getStudentStats(studentId: string) {
    let total = 0;
    let present = 0;
    let absent = 0;
    let late = 0;
    for (const rec of attendance) {
      const st = rec.records[studentId];
      if (st) {
        total++;
        if (st === 'Var') present++;
        if (st === 'Yok') absent++;
        if (st === 'Geç') late++;
      }
    }
    const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 100;
    return { total, present, absent, late, rate };
  }

  const presentCount = Object.values(draftStatuses).filter((v) => v === 'Var').length;
  const absentCount = Object.values(draftStatuses).filter((v) => v === 'Yok').length;
  const lateCount = Object.values(draftStatuses).filter((v) => v === 'Geç').length;

  const filteredRoster = students.filter((s) => {
    if (selectedClass !== 'Tümü' && s.className !== selectedClass) return false;
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      return s.fullName.toLowerCase().includes(q) || s.schoolNumber.includes(q);
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Sub-navigation & Export */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => {
              setSubTab('rollcall');
              if (selectedClass === 'Tümü') setSelectedClass(classList[0] || '5/A');
            }}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'rollcall' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Günlük Yoklama Al
          </button>
          <button
            type="button"
            onClick={() => setSubTab('roster')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'roster' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Öğrenci Listesi & Devamsızlık Özeti
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => exportAttendanceAsCsv(attendance, students)}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Devamsızlık CSV İndir
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('roster');
              setShowAddStudent((prev) => !prev);
            }}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Öğrenci Ekle
          </button>
        </div>
      </div>

      {subTab === 'rollcall' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left: Active Roll Call Table */}
          <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Şube</label>
                <select
                  value={selectedClass}
                  onChange={(e) => setSelectedClass(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                >
                  {classList.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tarih</label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ders Saati</label>
                <select
                  value={selectedPeriod}
                  onChange={(e) => setSelectedPeriod(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                >
                  {[1, 2, 3, 4, 5, 6, 7].map((p) => (
                    <option key={p} value={p}>{p}. Ders</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ders</label>
                <input
                  type="text"
                  value={selectedSubject}
                  onChange={(e) => setSelectedSubject(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-4 font-mono tabular-nums text-slate-700">
                <span>Mevcut: <strong>{classStudents.length}</strong></span>
                <span className="text-emerald-700">Var: <strong>{presentCount}</strong></span>
                <span className="text-red-700">Yok: <strong>{absentCount}</strong></span>
                <span className="text-amber-700">Geç: <strong>{lateCount}</strong></span>
              </div>

              <button
                type="button"
                onClick={markAllPresent}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5" />
                Tümünü Var İşaretle
              </button>
            </div>

            <div className="divide-y divide-slate-200">
              {classStudents.map((stu) => {
                const currentStatus = draftStatuses[stu.id] || 'Var';
                return (
                  <div
                    key={stu.id}
                    className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono text-xs font-semibold text-slate-500 w-10 tabular-nums shrink-0">
                        {stu.schoolNumber}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">{stu.fullName}</div>
                        <div className="text-xs text-slate-500 truncate">Veli: {stu.guardianName}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {ATTENDANCE_OPTIONS.map((opt) => {
                        const active = currentStatus === opt.status;
                        return (
                          <button
                            key={opt.status}
                            type="button"
                            onClick={() =>
                              setDraftStatuses((prev) => ({ ...prev, [stu.id]: opt.status }))
                            }
                            className={`px-3 py-1.5 text-xs font-semibold border rounded-md transition-colors inline-flex items-center gap-1 cursor-pointer ${
                              active
                                ? opt.style
                                : 'bg-white text-slate-500 border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            {opt.status === 'Var' && <Check className="w-3 h-3" />}
                            {opt.status === 'Yok' && <X className="w-3 h-3" />}
                            {opt.status === 'Geç' && <Clock className="w-3 h-3" />}
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="p-5 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs font-medium text-emerald-700">
                {saveMessage && (
                  <span className="inline-flex items-center gap-1.5">
                    <FileCheck2 className="w-4 h-4" />
                    {saveMessage}
                  </span>
                )}
              </div>
              <button
                type="button"
                disabled={savingAttendance}
                onClick={handleSaveRollCall}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer"
              >
                {savingAttendance ? 'Kaydediliyor...' : 'Yoklamayı Kaydet'}
              </button>
            </div>
          </div>

          {/* Right: Recent Attendance History */}
          <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="font-display text-base font-bold text-slate-900">Son Kayıtlı Yoklamalar</h3>
            <div className="space-y-3">
              {attendance.slice(0, 8).map((rec) => {
                const values = Object.values(rec.records);
                const absent = values.filter((v) => v === 'Yok').length;
                const late = values.filter((v) => v === 'Geç').length;
                return (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => {
                      setSelectedClass(rec.className);
                      setSelectedDate(rec.date);
                      setSelectedPeriod(rec.period);
                      setSelectedSubject(rec.subject);
                    }}
                    className="w-full text-left p-3.5 border border-slate-200 hover:border-blue-300 rounded-lg transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold text-blue-700">{rec.className}</span>
                      <span className="font-mono text-slate-500 tabular-nums">{rec.date} &middot; {rec.period}. Ders</span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900 mt-1">{rec.subject}</div>
                    <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                      {values.length} öğrenci &middot; {absent} yok &middot; {late} geç
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {showAddStudent && (
            <form
              onSubmit={handleCreateStudent}
              className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 items-end"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Okul No</label>
                <input
                  type="text"
                  value={newSchoolNo}
                  onChange={(e) => setNewSchoolNo(e.target.value)}
                  placeholder="509"
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                  required
                />
              </div>
              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ad Soyad</label>
                <input
                  type="text"
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  placeholder="Öğrenci Adı Soyadı"
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Şube</label>
                <select
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                >
                  {classList.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Veli Adı / Tel</label>
                <input
                  type="text"
                  value={newGuardianName}
                  onChange={(e) => setNewGuardianName(e.target.value)}
                  placeholder="Veli Adı"
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <button
                  type="submit"
                  className="w-full py-2 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  Listeye Ekle
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {['Tümü', ...classList].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setSelectedClass(c)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      selectedClass === c ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Öğrenci adı veya okul no ara..."
                className="w-full sm:w-64 px-3.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Okul No</th>
                    <th className="py-3 px-4">Öğrenci Adı Soyadı</th>
                    <th className="py-3 px-4">Şube</th>
                    <th className="py-3 px-4">Veli İletişim</th>
                    <th className="py-3 px-4 text-right">Devam Oranı</th>
                    <th className="py-3 px-4 text-right">Katılım Puanı</th>
                    <th className="py-3 px-4 text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {filteredRoster.map((stu) => {
                    const st = getStudentStats(stu.id);
                    return (
                      <tr key={stu.id} className="hover:bg-slate-50/80">
                        <td className="py-3 px-4 font-mono font-semibold text-slate-700 tabular-nums">
                          {stu.schoolNumber}
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-900">{stu.fullName}</td>
                        <td className="py-3 px-4 font-mono text-slate-600">{stu.className}</td>
                        <td className="py-3 px-4 text-slate-600">
                          {stu.guardianName} &middot; <span className="font-mono tabular-nums">{stu.guardianPhone}</span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          <span className={st.absent > 0 ? 'text-amber-700 font-semibold' : 'text-emerald-700 font-semibold'}>
                            %{st.rate}
                          </span>{' '}
                          <span className="text-slate-400">({st.absent} yok)</span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {stu.participationPoints}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => onDeleteStudent(stu.id)}
                            title="Öğrenciyi kaldır"
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-md cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
