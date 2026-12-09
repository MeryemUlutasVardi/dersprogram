import { useState, type FormEvent } from 'react';
import { Calendar, CheckSquare, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { AnnualPlanItem, DayOfWeek, ScheduleSlot } from '../types.ts';

interface ScheduleModuleProps {
  schedule: ScheduleSlot[];
  annualPlan: AnnualPlanItem[];
  onAddSlot: (slot: Omit<ScheduleSlot, 'id'>) => Promise<void>;
  onDeleteSlot: (id: string) => Promise<void>;
  onGoToAttendance: (className: string, period: number, subject: string) => void;
  onGoToMaarifWithPlan: (plan: AnnualPlanItem) => void;
}

const DAYS: DayOfWeek[] = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma'];

const PERIOD_TIMES: Record<number, string> = {
  1: '08:30 - 09:10',
  2: '09:20 - 10:00',
  3: '10:10 - 10:50',
  4: '11:00 - 11:40',
  5: '12:00 - 12:40',
  6: '13:30 - 14:10',
  7: '14:20 - 15:00',
};

export function ScheduleModule({
  schedule,
  annualPlan,
  onAddSlot,
  onDeleteSlot,
  onGoToAttendance,
  onGoToMaarifWithPlan,
}: ScheduleModuleProps) {
  const [selectedSlot, setSelectedSlot] = useState<ScheduleSlot | null>(schedule[0] ?? null);
  const [showAddForm, setShowAddForm] = useState(false);

  const [newDay, setNewDay] = useState<DayOfWeek>('Pazartesi');
  const [newPeriod, setNewPeriod] = useState(4);
  const [newClassName, setNewClassName] = useState('5/A');
  const [newSubject, setNewSubject] = useState('Fen Bilimleri');
  const [newRoom, setNewRoom] = useState('Fen Lab');
  const [newLinkedPlanId, setNewLinkedPlanId] = useState<string>(annualPlan[0]?.id ?? '');
  const [saving, setSaving] = useState(false);

  const planMap = new Map(annualPlan.map((p) => [p.id, p]));
  const totalHours = schedule.length;
  const distinctClasses = Array.from(new Set(schedule.map((s) => s.className))).sort();

  async function handleCreateSlot(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onAddSlot({
        day: newDay,
        period: newPeriod,
        timeRange: PERIOD_TIMES[newPeriod] || '08:30 - 09:10',
        className: newClassName,
        subject: newSubject,
        room: newRoom,
        linkedPlanId: newLinkedPlanId || undefined,
      });
      setShowAddForm(false);
    } finally {
      setSaving(false);
    }
  }

  const selectedLinkedPlan = selectedSlot?.linkedPlanId ? planMap.get(selectedSlot.linkedPlanId) : undefined;

  return (
    <div className="space-y-6">
      {/* Summary Strip & Action Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-8">
          <div>
            <div className="text-xs text-slate-500">Haftalık Ders Yükü</div>
            <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-0.5">
              {totalHours} Saat
            </div>
          </div>
          <div className="h-8 w-px bg-slate-200 hidden sm:block" />
          <div>
            <div className="text-xs text-slate-500">Girilen Şubeler</div>
            <div className="font-mono text-sm font-semibold text-slate-900 mt-1">
              {distinctClasses.join(' · ')}
            </div>
          </div>
          <div className="h-8 w-px bg-slate-200 hidden sm:block" />
          <div>
            <div className="text-xs text-slate-500">Eğitim Öğretim Haftası</div>
            <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums mt-1">
              14. Hafta (Aralık 2026)
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((prev) => !prev)}
          className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          {showAddForm ? 'Formu Kapat' : 'Ders Saati Ekle'}
        </button>
      </div>

      {/* Add Slot Drawer */}
      {showAddForm && (
        <form
          onSubmit={handleCreateSlot}
          className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 items-end"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Gün</label>
            <select
              value={newDay}
              onChange={(e) => setNewDay(e.target.value as DayOfWeek)}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
            >
              {DAYS.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Ders Saati</label>
            <select
              value={newPeriod}
              onChange={(e) => setNewPeriod(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
            >
              {[1, 2, 3, 4, 5, 6, 7].map((p) => (
                <option key={p} value={p}>{p}. Ders ({PERIOD_TIMES[p]})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Sınıf / Şube</label>
            <input
              type="text"
              value={newClassName}
              onChange={(e) => setNewClassName(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Ders Adı</label>
            <input
              type="text"
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Derslik / Lab</label>
            <input
              type="text"
              value={newRoom}
              onChange={(e) => setNewRoom(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              required
            />
          </div>
          <div>
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              {saving ? 'Ekleniyor...' : 'Programa Kaydet'}
            </button>
          </div>
        </form>
      )}

      {/* Timetable Grid + Selected Slot Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-3 w-28">Saat</th>
                  {DAYS.map((day) => (
                    <th key={day} className="py-3 px-3 min-w-[130px]">{day}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {[1, 2, 3, 4, 5, 6, 7].map((period) => (
                  <tr key={period} className="hover:bg-slate-50/60">
                    <td className="py-3 px-3 align-top border-r border-slate-200 bg-slate-50/40">
                      <div className="font-semibold text-slate-900 tabular-nums">{period}. Ders</div>
                      <div className="font-mono text-[11px] text-slate-500 tabular-nums mt-0.5">
                        {PERIOD_TIMES[period]}
                      </div>
                    </td>
                    {DAYS.map((day) => {
                      const slot = schedule.find((s) => s.day === day && s.period === period);
                      const isSelected = slot && selectedSlot?.id === slot.id;
                      return (
                        <td key={day} className="p-1.5 align-top border-r border-slate-100 last:border-r-0">
                          {slot ? (
                            <button
                              type="button"
                              onClick={() => setSelectedSlot(slot)}
                              className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-blue-50 border-blue-600 text-slate-900'
                                  : 'bg-slate-50/70 border-slate-200 hover:border-blue-300 hover:bg-white'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-mono font-semibold text-blue-700">
                                  {slot.className}
                                </span>
                                <span className="text-[11px] text-slate-500 truncate">{slot.room}</span>
                              </div>
                              <div className="font-semibold text-slate-900 mt-1 truncate">
                                {slot.subject}
                              </div>
                            </button>
                          ) : (
                            <div className="h-14 flex items-center justify-center text-slate-300 select-none">
                              —
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Selected Lesson Inspector */}
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          {selectedSlot ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-500">
                    {selectedSlot.day} &middot; {selectedSlot.period}. Ders ({selectedSlot.timeRange})
                  </div>
                  <h3 className="font-display text-xl font-bold text-slate-900 mt-1">
                    {selectedSlot.className} — {selectedSlot.subject}
                  </h3>
                  <div className="text-xs text-slate-600 mt-1">Derslik: {selectedSlot.room}</div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await onDeleteSlot(selectedSlot.id);
                    setSelectedSlot(null);
                  }}
                  title="Ders saatini programdan kaldır"
                  className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {selectedLinkedPlan ? (
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-blue-700" />
                    Bağlı Yıllık Plan Kazanımı ({selectedLinkedPlan.outcomeCode})
                  </div>
                  <div className="text-sm font-medium text-slate-900 leading-snug">
                    {selectedLinkedPlan.outcomeTitle}
                  </div>
                  <div className="text-xs text-slate-500">
                    Ünite: {selectedLinkedPlan.unit} &middot; Değerler: {selectedLinkedPlan.values.join(', ')}
                  </div>
                </div>
              ) : (
                <div className="pt-4 border-t border-slate-200 text-xs text-slate-500">
                  Bu ders saati için yıllık plan bağlantısı seçilmedi.
                </div>
              )}

              <div className="pt-4 border-t border-slate-200 space-y-2.5">
                <button
                  type="button"
                  onClick={() =>
                    onGoToAttendance(selectedSlot.className, selectedSlot.period, selectedSlot.subject)
                  }
                  className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CheckSquare className="w-4 h-4" />
                  Bu Ders İçin Yoklama Al
                </button>

                {selectedLinkedPlan && (
                  <button
                    type="button"
                    onClick={() => onGoToMaarifWithPlan(selectedLinkedPlan)}
                    className="w-full py-2.5 px-4 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-blue-700" />
                    Kazanıma Uygun Maarif Etkinliği Hazırla
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="text-sm text-slate-500 py-8 text-center">
              Ayrıntıları görmek ve yoklama başlatmak için tablodan bir ders seçin.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
