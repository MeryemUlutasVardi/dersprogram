import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Play,
  Plus,
  Printer,
  Radio,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AnnualPlanItem,
  InteractiveActivityType,
  MaarifActivityPlan,
  SimulationKind,
  StudentSubmission,
} from '../types.ts';
import {
  exportActivityAsHtml,
  exportActivityAsJson,
  exportActivityAsWord,
} from '../utils/exportActivity.ts';

interface MaarifPlannerModuleProps {
  activities: MaarifActivityPlan[];
  submissions: StudentSubmission[];
  prefillPlan: AnnualPlanItem | null;
  authToken: string;
  onClearPrefill: () => void;
  onActivityCreated: (act: MaarifActivityPlan) => void;
  onToggleLive: (id: string, isLive: boolean) => Promise<void>;
  onDeleteActivity: (id: string) => Promise<void>;
  onLaunchStudentPreview: (code: string) => void;
}

const VALUE_OPTIONS = [
  'Merak',
  'Sorumluluk',
  'Adalet',
  'Saygı',
  'Sabır',
  'Çalışkanlık',
  'İş Birliği',
  'Dürüstlük',
  'Tasarruf',
  'Estetik Duyarlılık',
];

const INTERACTIVE_TYPE_LABELS: Record<InteractiveActivityType, string> = {
  simulation: 'Etkileşimli Simülasyon Laboratuvarı',
  matching: 'Kavram Eşleştirme Tahtası',
  scenario: 'Erdem-Değer-Eylem Senaryosu',
  quiz: 'Çoklu Ölçme & İzleme Quiz',
};

export function MaarifPlannerModule({
  activities,
  submissions,
  prefillPlan,
  authToken,
  onClearPrefill,
  onActivityCreated,
  onToggleLive,
  onDeleteActivity,
  onLaunchStudentPreview,
}: MaarifPlannerModuleProps) {
  const [selectedId, setSelectedId] = useState<string>(activities[0]?.id ?? '');
  const [showGenerator, setShowGenerator] = useState<boolean>(Boolean(prefillPlan));
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Generator Form State
  const [grade, setGrade] = useState('5. Sınıf');
  const [subject, setSubject] = useState('Fen Bilimleri');
  const [topic, setTopic] = useState('');
  const [outcomeCode, setOutcomeCode] = useState('');
  const [outcomeText, setOutcomeText] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(40);
  const [interactiveType, setInteractiveType] = useState<InteractiveActivityType>('quiz');
  const [simulationKind, setSimulationKind] = useState<SimulationKind>('light_shadow');
  const [selectedValues, setSelectedValues] = useState<string[]>(['Merak', 'Sorumluluk', 'İş Birliği']);

  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  useEffect(() => {
    if (prefillPlan) {
      setGrade(prefillPlan.grade);
      setSubject(prefillPlan.subject);
      setTopic(prefillPlan.unit);
      setOutcomeCode(prefillPlan.outcomeCode);
      setOutcomeText(prefillPlan.outcomeTitle);
      setSelectedValues(prefillPlan.values.length ? prefillPlan.values : ['Merak', 'Sorumluluk']);
      setShowGenerator(true);
    }
  }, [prefillPlan]);

  useEffect(() => {
    if (!activities.some((a) => a.id === selectedId) && activities.length > 0) {
      setSelectedId(activities[0].id);
    }
  }, [activities, selectedId]);

  const selectedActivity = activities.find((a) => a.id === selectedId) ?? activities[0] ?? null;
  const activitySubmissions = selectedActivity
    ? submissions.filter((s) => s.activityId === selectedActivity.id)
    : [];

  function toggleValue(val: string) {
    setSelectedValues((prev) =>
      prev.includes(val) ? prev.filter((v) => v !== val) : [...prev, val]
    );
  }

  async function handleGeneratePlan(e: FormEvent) {
    e.preventDefault();
    setGenError(null);
    setIsGenerating(true);
    try {
      const res = await fetch('/api/maarif/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          grade,
          subject,
          topic,
          outcomeCode,
          outcomeText,
          interactiveType,
          simulationKind,
          valuesFocus: selectedValues,
          durationMinutes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setGenError(data.error || 'Maarif Modeli etkinliği oluşturulamadı.');
        return;
      }
      onActivityCreated(data as MaarifActivityPlan);
      setSelectedId(data.id);
      setShowGenerator(false);
      onClearPrefill();
      setTopic('');
      setOutcomeCode('');
      setOutcomeText('');
    } catch {
      setGenError('Sunucu bağlantısı kurulurken hata oluştu.');
    } finally {
      setIsGenerating(false);
    }
  }

  async function copyJoinLink(code: string) {
    const shareUrl = `${window.location.origin}/?kod=${code}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      setCopiedCode(code);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Action Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            Türkiye Yüzyılı Maarif Modeli Etkinlik Stüdyosu
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Öğrenme çıktısı, süreç bileşenleri, Erdem-Değer-Eylem ve etkileşimli sınıf uygulaması içeren etkinlik planları üretin, dışa aktarın ve yayınlayın.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowGenerator((prev) => !prev);
            if (showGenerator) onClearPrefill();
          }}
          className="px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          {showGenerator ? 'Plan Listesine Dön' : 'Yeni Maarif Etkinliği Oluştur'}
        </button>
      </div>

      {/* Maarif Modeli Activity Generator Panel */}
      {showGenerator && (
        <form
          onSubmit={handleGeneratePlan}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 no-print"
        >
          <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Maarif Modeli Uyumlu Etkinlik Planı & Etkileşimli Uygulama Oluşturucu
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Alan becerileri, kavramsal beceriler, 4 aşamalı öğrenme yaşantısı, farklılaştırma ve öğrenci etkileşimli görevleri otomatik olarak hazırlanır.
              </p>
            </div>
            {prefillPlan && (
              <span className="text-xs font-mono font-semibold text-blue-700">
                Yıllık Plandan Aktarıldı: {prefillPlan.outcomeCode}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Sınıf Düzeyi</label>
              <select
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              >
                <option>4. Sınıf</option>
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
                placeholder="Fen Bilimleri, Matematik, Türkçe..."
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Öğrenme Çıktısı Kodu</label>
              <input
                type="text"
                value={outcomeCode}
                onChange={(e) => setOutcomeCode(e.target.value)}
                placeholder="Örn: FB.5.3.1"
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Süre (Dakika)</label>
              <input
                type="number"
                min={15}
                max={80}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Konu / Tema Başlığı</label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Örn: Maddelerin Isı İletkenliği ve Yalıtımı"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Etkileşimli Uygulama Türü
              </label>
              <select
                value={interactiveType}
                onChange={(e) => setInteractiveType(e.target.value as InteractiveActivityType)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              >
                <option value="quiz">Çoklu Ölçme & İzleme Quiz</option>
                <option value="matching">Kavram Eşleştirme Tahtası</option>
                <option value="scenario">Erdem-Değer-Eylem Senaryo Stüdyosu</option>
                <option value="simulation">Etkileşimli Simülasyon Görevi</option>
              </select>
            </div>

            {interactiveType === 'simulation' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Simülasyon Laboratuvarı
                </label>
                <select
                  value={simulationKind}
                  onChange={(e) => setSimulationKind(e.target.value as SimulationKind)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                >
                  <option value="light_shadow">Işık ve Tam Gölge Tezgâhı</option>
                  <option value="force_motion">Dinamometre ve Sürtünme Deneyi</option>
                  <option value="fraction_balance">Kesir ve Oran Denge Modeli</option>
                </select>
              </div>
            )}

            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Öğrenme Çıktısı / Kazanım Açıklaması (İsteğe Bağlı)
              </label>
              <textarea
                rows={2}
                value={outcomeText}
                onChange={(e) => setOutcomeText(e.target.value)}
                placeholder="Öğrenme çıktısı metnini yazın veya boş bırakın; modele göre otomatik oluşturulsun..."
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <div className="text-xs font-semibold text-slate-700 mb-2">
                Erdem-Değer-Eylem Çerçevesi Öncelikleri
              </div>
              <div className="flex flex-wrap gap-2">
                {VALUE_OPTIONS.map((val) => {
                  const active = selectedValues.includes(val);
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => toggleValue(val)}
                      className={`px-3 py-1.5 text-xs font-medium border rounded-lg transition-colors cursor-pointer ${
                        active
                          ? 'bg-blue-50 border-blue-600 text-blue-800'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      {val}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {genError && (
            <div className="p-3.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg">
              {genError}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => {
                setShowGenerator(false);
                onClearPrefill();
              }}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              İptal
            </button>
            <button
              type="submit"
              disabled={isGenerating}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors inline-flex items-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              {isGenerating
                ? 'Maarif Modeli İçeriği Hazırlanıyor...'
                : 'Maarif Etkinliği ve Etkileşimli Uygulama Oluştur'}
            </button>
          </div>
        </form>
      )}

      {/* Main Split: Activity Library (Left) + Full Plan & Export & Live Results (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left List */}
        <div className="xl:col-span-4 space-y-2.5 no-print">
          {activities.map((act) => {
            const active = selectedActivity?.id === act.id;
            const subCount = submissions.filter((s) => s.activityId === act.id).length;
            return (
              <button
                key={act.id}
                type="button"
                onClick={() => setSelectedId(act.id)}
                className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-50/70 border-blue-600'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500">
                    {act.grade} &middot; {act.subject}
                  </span>
                  <span className="font-mono font-semibold text-blue-700">{act.joinCode}</span>
                </div>
                <div className="font-display text-sm font-bold text-slate-900 mt-1.5 leading-snug">
                  {act.title}
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 mt-2">
                  <span>{INTERACTIVE_TYPE_LABELS[act.interactiveType]}</span>
                  <span className="font-mono tabular-nums">
                    {act.isLive ? 'Yayında' : 'Kapalı'} &middot; {subCount} Yanıt
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right Plan Sheet + Export + Live Student Participation */}
        {selectedActivity ? (
          <div className="xl:col-span-8 space-y-6">
            {/* Control & Export Toolbar */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 no-print">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs text-slate-500">
                    Öğrenci Katılım Kodu:{' '}
                    <span className="font-mono font-bold text-slate-900">{selectedActivity.joinCode}</span>
                    {' · '}
                    <span>{selectedActivity.isLive ? 'Canlı Katılım Açık' : 'Katılım Kapalı'}</span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-slate-900">
                    {selectedActivity.title}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleLive(selectedActivity.id, !selectedActivity.isLive)}
                    className={`px-3 py-2 text-xs font-semibold border rounded-lg inline-flex items-center gap-1.5 cursor-pointer ${
                      selectedActivity.isLive
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                        : 'bg-slate-100 text-slate-700 border-slate-300'
                    }`}
                  >
                    <Radio className="w-3.5 h-3.5" />
                    {selectedActivity.isLive ? 'Yayında (Kapat)' : 'Yayına Aç'}
                  </button>

                  <button
                    type="button"
                    onClick={() => copyJoinLink(selectedActivity.joinCode)}
                    className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedCode === selectedActivity.joinCode ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        Bağlantı Kopyalandı
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Katılım Bağlantısı
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onLaunchStudentPreview(selectedActivity.joinCode)}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Öğrenci Uygulamasını Aç
                  </button>
                </div>
              </div>

              {/* Export Bar */}
              <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-600 mr-1">Etkinliği Dışa Aktar:</span>
                  <button
                    type="button"
                    onClick={() => exportActivityAsWord(selectedActivity)}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-blue-700" />
                    Word (.doc)
                  </button>
                  <button
                    type="button"
                    onClick={() => exportActivityAsHtml(selectedActivity)}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-slate-600" />
                    HTML Belgesi
                  </button>
                  <button
                    type="button"
                    onClick={() => exportActivityAsJson(selectedActivity)}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-600" />
                    JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-slate-600" />
                    Yazdır / PDF
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onDeleteActivity(selectedActivity.id)}
                  className="px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 rounded-md inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Planı Sil
                </button>
              </div>
            </div>

            {/* Official Türkiye Yüzyılı Maarif Modeli Printable Lesson Plan Sheet */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
              <div className="border-b border-slate-200 pb-4">
                <div className="text-xs font-semibold text-blue-700 tracking-wide">
                  TÜRKİYE YÜZYILI MAARİF MODELİ DERS ETKİNLİĞİ PLANI
                </div>
                <h4 className="font-display text-lg font-bold text-slate-900 mt-1">
                  {selectedActivity.title}
                </h4>
                <div className="text-xs text-slate-600 mt-1.5 flex flex-wrap items-center gap-2">
                  <span>{selectedActivity.grade}</span>
                  <span aria-hidden="true">&middot;</span>
                  <span>{selectedActivity.subject}</span>
                  <span aria-hidden="true">&middot;</span>
                  <span className="font-mono tabular-nums">{selectedActivity.durationMinutes} Dakika</span>
                  <span aria-hidden="true">&middot;</span>
                  <span className="font-mono font-semibold text-slate-800">{selectedActivity.outcomeCode}</span>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-700 mb-1">Öğrenme Çıktısı (Kazanım)</div>
                <p className="text-sm text-slate-900 leading-relaxed">{selectedActivity.outcomeText}</p>
              </div>

              {/* Maarif Holistic Components Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200 text-xs">
                <div>
                  <div className="font-semibold text-slate-800 mb-1">Alan Becerileri</div>
                  <p className="text-slate-600 leading-relaxed">
                    {selectedActivity.maarifComponents.fieldSkills.join(' · ')}
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-slate-800 mb-1">Kavramsal Beceriler</div>
                  <p className="text-slate-600 leading-relaxed">
                    {selectedActivity.maarifComponents.conceptualSkills.join(' · ')}
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-slate-800 mb-1">
                    Sosyal-Duygusal Öğrenme Becerileri (SDB)
                  </div>
                  <p className="text-slate-600 leading-relaxed">
                    {selectedActivity.maarifComponents.socialEmotionalSkills.join(' · ')}
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-slate-800 mb-1">
                    Erdem-Değer-Eylem & Okuryazarlık
                  </div>
                  <p className="text-slate-600 leading-relaxed">
                    <strong>Değerler:</strong> {selectedActivity.maarifComponents.values.join(', ')}
                    <br />
                    <strong>Okuryazarlık:</strong> {selectedActivity.maarifComponents.literacySkills.join(', ')}
                  </p>
                </div>
              </div>

              {/* 4 Stages of Learning Experiences */}
              <div className="space-y-3 pt-4 border-t border-slate-200">
                <div className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Öğrenme-Öğretme Yaşantıları
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="font-semibold text-slate-900 mb-1">
                      1. Temel Kabuller & Ön Değerlendirme
                    </div>
                    <p className="text-slate-600 leading-relaxed">
                      {selectedActivity.learningStages.preAssessment}
                    </p>
                  </div>
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="font-semibold text-slate-900 mb-1">
                      2. Köprü Kurma & Merak Uyandırma
                    </div>
                    <p className="text-slate-600 leading-relaxed">
                      {selectedActivity.learningStages.bridgingAndCuriosity}
                    </p>
                  </div>
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="font-semibold text-slate-900 mb-1">
                      3. Öğrenme Uygulamaları (Etkileşimli Süreç)
                    </div>
                    <p className="text-slate-600 leading-relaxed">
                      {selectedActivity.learningStages.learningPractices}
                    </p>
                  </div>
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="font-semibold text-slate-900 mb-1">
                      4. Ölçme, Değerlendirme & Öz Yansıtma
                    </div>
                    <p className="text-slate-600 leading-relaxed">
                      {selectedActivity.learningStages.assessmentAndReflection}
                    </p>
                  </div>
                </div>
              </div>

              {/* Differentiation */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-200 text-xs">
                <div>
                  <div className="font-semibold text-slate-900 mb-1">Farklılaştırma — Zenginleştirme</div>
                  <p className="text-slate-600 leading-relaxed">
                    {selectedActivity.differentiation.enrichment}
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-slate-900 mb-1">Farklılaştırma — Destekleme</div>
                  <p className="text-slate-600 leading-relaxed">
                    {selectedActivity.differentiation.support}
                  </p>
                </div>
              </div>
            </div>

            {/* Live Student Participation Results Table */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
              <div className="p-5 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h4 className="font-display text-base font-bold text-slate-900">
                    Canlı Öğrenci Katılımları ve Yanıtları
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Öğrenciler <strong className="font-mono text-slate-800">{selectedActivity.joinCode}</strong> koduyla katıldıkça yanıtlar burada görünür.
                  </p>
                </div>
                <span className="font-mono text-sm font-semibold text-blue-700 tabular-nums">
                  {activitySubmissions.length} Katılım
                </span>
              </div>

              {activitySubmissions.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                        <th className="py-3 px-4">Öğrenci</th>
                        <th className="py-3 px-4">Şube</th>
                        <th className="py-3 px-4 text-right">Başarı</th>
                        <th className="py-3 px-4">Öz Yansıtma / Gerekçe</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {activitySubmissions.map((sub) => (
                        <tr key={sub.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-semibold text-slate-900">
                            {sub.studentName}
                            <span className="block font-mono text-[11px] font-normal text-slate-500 tabular-nums">
                              No: {sub.studentNumber}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-600">{sub.className}</td>
                          <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                            {sub.score} / {sub.maxScore}
                          </td>
                          <td className="py-3 px-4 text-slate-600 max-w-md">
                            {sub.selectedOption && (
                              <div className="font-medium text-slate-800 mb-0.5">
                                Seçim: {sub.selectedOption}
                              </div>
                            )}
                            {sub.justification && (
                              <div className="text-slate-600 mb-0.5">Gerekçe: {sub.justification}</div>
                            )}
                            <div>{sub.reflection || sub.details || '—'}</div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-8 text-center text-xs text-slate-500">
                  Henüz öğrenci yanıtı gönderilmedi. “Öğrenci Uygulamasını Aç” butonuna tıklayarak deneyebilir veya kodu öğrencilerinizle paylaşabilirsiniz.
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
            Henüz etkinlik planı yok. Yukarıdaki butondan yeni bir Türkiye Yüzyılı Maarif Modeli etkinliği oluşturun.
          </div>
        )}
      </div>
    </div>
  );
}
