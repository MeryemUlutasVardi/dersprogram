import { useState, type FormEvent } from 'react';
import { CheckCircle2, Clock, Download, Plus, Sparkles } from 'lucide-react';
import type { AnnualPlanItem, PlanStatus } from '../types.ts';
import { exportAnnualPlanAsCsv } from '../utils/exportActivity.ts';

interface AnnualPlanModuleProps {
  annualPlan: AnnualPlanItem[];
  onUpdatePlan: (id: string, patch: Partial<AnnualPlanItem>) => Promise<void>;
  onAddPlan: (item: Partial<AnnualPlanItem>) => Promise<void>;
  onPrepareMaarifActivity: (plan: AnnualPlanItem) => void;
}

const STATUS_STYLES: Record<PlanStatus, string> = {
  İşlendi: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  Planlandı: 'text-blue-700 bg-blue-50 border-blue-200',
  Ertelendi: 'text-amber-700 bg-amber-50 border-amber-200',
};

export function AnnualPlanModule({
  annualPlan,
  onUpdatePlan,
  onAddPlan,
  onPrepareMaarifActivity,
}: AnnualPlanModuleProps) {
  const [gradeFilter, setGradeFilter] = useState<string>('Tümü');
  const [statusFilter, setStatusFilter] = useState<string>('Tümü');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(annualPlan[0]?.id ?? null);
  const [showNewForm, setShowNewForm] = useState(false);

  // New outcome form state
  const [week, setWeek] = useState(16);
  const [dateRange, setDateRange] = useState('21 - 25 Aralık 2026');
  const [grade, setGrade] = useState('5. Sınıf');
  const [subject, setSubject] = useState('Fen Bilimleri');
  const [unit, setUnit] = useState('');
  const [outcomeCode, setOutcomeCode] = useState('');
  const [outcomeTitle, setOutcomeTitle] = useState('');
  const [valuesText, setValuesText] = useState('Merak, Sorumluluk, Çalışkanlık');
  const [saving, setSaving] = useState(false);

  const grades = ['Tümü', ...Array.from(new Set(annualPlan.map((p) => p.grade)))];

  const filtered = annualPlan.filter((item) => {
    if (gradeFilter !== 'Tümü' && item.grade !== gradeFilter) return false;
    if (statusFilter !== 'Tümü' && item.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        item.unit.toLowerCase().includes(q) ||
        item.outcomeTitle.toLowerCase().includes(q) ||
        item.outcomeCode.toLowerCase().includes(q) ||
        item.subject.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const completedCount = annualPlan.filter((p) => p.status === 'İşlendi').length;

  async function handleCreateOutcome(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onAddPlan({
        week,
        dateRange,
        grade,
        subject,
        unit,
        outcomeCode: outcomeCode || `TYMM.${week}.1`,
        outcomeTitle,
        values: valuesText.split(',').map((v) => v.trim()).filter(Boolean),
        hours: 4,
        status: 'Planlandı',
      });
      setUnit('');
      setOutcomeCode('');
      setOutcomeTitle('');
      setShowNewForm(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Toolbar & Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-6">
            <div>
              <div className="text-xs text-slate-500">Toplam Kazanım</div>
              <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {annualPlan.length} Öğrenme Çıktısı
              </div>
            </div>
            <div className="h-8 w-px bg-slate-200 hidden sm:block" />
            <div>
              <div className="text-xs text-slate-500">Tamamlanan İlerleme</div>
              <div className="font-mono text-xl font-semibold text-emerald-700 tabular-nums">
                {completedCount} / {annualPlan.length} İşlendi
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => exportAnnualPlanAsCsv(filtered)}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              CSV İndir
            </button>
            <button
              type="button"
              onClick={() => setShowNewForm((prev) => !prev)}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {showNewForm ? 'Formu Kapat' : 'Yeni Kazanım Ekle'}
            </button>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="pt-4 border-t border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {grades.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGradeFilter(g)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    gradeFilter === g
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {['Tümü', 'Planlandı', 'İşlendi', 'Ertelendi'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    statusFilter === st
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Kazanım kodu, ünite veya konu ara..."
            className="w-full md:w-72 px-3.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
          />
        </div>
      </div>

      {/* New Annual Plan Outcome Form */}
      {showNewForm && (
        <form
          onSubmit={handleCreateOutcome}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <h3 className="font-display text-base font-bold text-slate-900">
            Yıllık Plana Yeni Maarif Modeli Kazanımı Ekle
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Hafta</label>
              <input
                type="number"
                min={1}
                max={40}
                value={week}
                onChange={(e) => setWeek(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tarih Aralığı</label>
              <input
                type="text"
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Sınıf</label>
              <select
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              >
                <option>5. Sınıf</option>
                <option>6. Sınıf</option>
                <option>7. Sınıf</option>
                <option>8. Sınıf</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ders</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                required
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ünite / Tema</label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="Örn: Madde ve Doğası"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kazanım Kodu</label>
              <input
                type="text"
                value={outcomeCode}
                onChange={(e) => setOutcomeCode(e.target.value)}
                placeholder="Örn: FB.5.4.1"
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Erdem-Değer-Eylem</label>
              <input
                type="text"
                value={valuesText}
                onChange={(e) => setValuesText(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Öğrenme Çıktısı (Kazanım Metni)
              </label>
              <textarea
                rows={2}
                value={outcomeTitle}
                onChange={(e) => setOutcomeTitle(e.target.value)}
                placeholder="Öğrencilerin ulaşması beklenen öğrenme çıktısını yazın..."
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                required
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              {saving ? 'Kaydediliyor...' : 'Yıllık Plana Kaydet'}
            </button>
          </div>
        </form>
      )}

      {/* Annual Plan Items */}
      <div className="space-y-3">
        {filtered.map((item) => {
          const isOpen = expandedId === item.id;
          return (
            <div
              key={item.id}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden"
            >
              <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? null : item.id)}
                  className="text-left flex-1 space-y-1.5 cursor-pointer"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-slate-800 tabular-nums">
                      {item.week}. Hafta
                    </span>
                    <span aria-hidden="true">&middot;</span>
                    <span className="tabular-nums">{item.dateRange}</span>
                    <span aria-hidden="true">&middot;</span>
                    <span>{item.grade} {item.subject}</span>
                    <span aria-hidden="true">&middot;</span>
                    <span className="font-mono font-semibold text-blue-700">{item.outcomeCode}</span>
                  </div>

                  <h3 className="font-display text-base font-bold text-slate-900">
                    {item.unit} — <span className="font-medium text-slate-700">{item.outcomeTitle}</span>
                  </h3>
                </button>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <select
                    value={item.status}
                    onChange={(e) => onUpdatePlan(item.id, { status: e.target.value as PlanStatus })}
                    aria-label="Kazanım durumu"
                    className={`px-3 py-1.5 text-xs font-semibold border rounded-lg cursor-pointer ${STATUS_STYLES[item.status]}`}
                  >
                    <option value="Planlandı">Planlandı</option>
                    <option value="İşlendi">İşlendi</option>
                    <option value="Ertelendi">Ertelendi</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => onPrepareMaarifActivity(item)}
                    className="px-3.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Maarif Etkinliği Hazırla
                  </button>
                </div>
              </div>

              {isOpen && (
                <div className="px-5 pb-5 pt-4 border-t border-slate-100 bg-slate-50/60 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 text-xs">
                  <div>
                    <div className="font-semibold text-slate-800 mb-1.5">Süreç Bileşenleri</div>
                    <ul className="space-y-1 text-slate-600 list-disc list-inside">
                      {item.processComponents.map((pc, idx) => (
                        <li key={idx}>{pc}</li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <div className="font-semibold text-slate-800 mb-1.5">Kavramsal & Okuryazarlık Becerileri</div>
                    <div className="text-slate-600 space-y-1">
                      <p><strong className="text-slate-700">Kavramsal:</strong> {item.conceptualSkills.join(', ')}</p>
                      <p><strong className="text-slate-700">Okuryazarlık:</strong> {item.literacySkills.join(', ')}</p>
                      <p><strong className="text-slate-700">Değerler:</strong> {item.values.join(', ')}</p>
                    </div>
                  </div>

                  <div>
                    <div className="font-semibold text-slate-800 mb-1.5">Zenginleştirme</div>
                    <p className="text-slate-600 leading-relaxed">{item.differentiation.enrichment}</p>
                  </div>

                  <div>
                    <div className="font-semibold text-slate-800 mb-1.5">Destekleme & Ders Saati</div>
                    <p className="text-slate-600 leading-relaxed mb-2">{item.differentiation.support}</p>
                    <div className="text-slate-500 flex items-center gap-1.5 font-mono tabular-nums">
                      {item.status === 'İşlendi' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Clock className="w-3.5 h-3.5 text-blue-600" />
                      )}
                      Önerilen Süre: {item.hours} Ders Saati
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
            Seçilen filtrelere uygun yıllık plan kazanımı bulunamadı.
          </div>
        )}
      </div>
    </div>
  );
}
