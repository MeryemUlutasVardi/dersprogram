import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  HelpCircle,
  Play,
  RotateCcw,
  Send,
  Users,
  XCircle,
} from 'lucide-react';
import type { MaarifActivityPlan, StudentSubmission } from '../types.ts';
import {
  getOfflineActivityByCode,
  isApiUnavailableResponse,
  offlineSubmitParticipation,
} from '../utils/offlineFallback.ts';

interface InteractiveArenaProps {
  joinCode: string;
  isTeacherPreview?: boolean;
  onExit: () => void;
  onSubmissionSuccess?: () => void;
}

export function InteractiveArena({
  joinCode,
  isTeacherPreview = false,
  onExit,
  onSubmissionSuccess,
}: InteractiveArenaProps) {
  const [activity, setActivity] = useState<MaarifActivityPlan | null>(null);
  const [submissions, setSubmissions] = useState<StudentSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Student identity step
  const [studentName, setStudentName] = useState('');
  const [studentNumber, setStudentNumber] = useState('');
  const [className, setClassName] = useState('5/A');
  const [hasEntered, setHasEntered] = useState(isTeacherPreview);

  // Reflection & final submit
  const [reflection, setReflection] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState<StudentSubmission | null>(null);

  // --- SIMULATION 1: LIGHT & SHADOW STATE ---
  const [lightX, setLightX] = useState(60); // 40..200
  const [objectX, setObjectX] = useState(250); // 210..420
  const [objectRadius, setObjectRadius] = useState(32); // 18..50

  // --- SIMULATION 2: FORCE & FRICTION STATE ---
  const [surface, setSurface] = useState<'ice' | 'wood' | 'sandpaper'>('wood');
  const [massKg, setMassKg] = useState(4);
  const [appliedForce, setAppliedForce] = useState(12);

  // --- SIMULATION 3: FRACTION BALANCE STATE ---
  const [leftNum, setLeftNum] = useState(1);
  const [leftDen, setLeftDen] = useState(2);
  const [rightNum, setRightNum] = useState(2);
  const [rightDen, setRightDen] = useState(4);

  // --- MATCHING STATE ---
  const [selectedLeftId, setSelectedLeftId] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [matchWrongId, setMatchWrongId] = useState<string | null>(null);
  const [matchAttempts, setMatchAttempts] = useState(0);

  // --- SCENARIO STATE ---
  const [selectedScenarioOptId, setSelectedScenarioOptId] = useState<string | null>(null);
  const [scenarioJustification, setScenarioJustification] = useState('');

  // --- QUIZ STATE ---
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});

  async function fetchActivity() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/public/activities/${encodeURIComponent(joinCode)}`);
      if (isApiUnavailableResponse(res)) {
        const offline = getOfflineActivityByCode(joinCode);
        if (!offline) {
          setError(`"${joinCode}" kodlu bir etkinlik bulunamadı. Öğretmeninizden kodu doğrulayın.`);
        } else if (offline.closed) {
          setError('Bu etkinlik şu anda öğretmen tarafından kapatılmıştır.');
        } else {
          setActivity(offline.activity);
          setSubmissions(offline.submissions);
        }
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Etkinlik yüklenemedi.');
        return;
      }
      setActivity(data.activity as MaarifActivityPlan);
      setSubmissions((data.stats?.submissions || []) as StudentSubmission[]);
    } catch {
      const offline = getOfflineActivityByCode(joinCode);
      if (offline && !offline.closed) {
        setActivity(offline.activity);
        setSubmissions(offline.submissions);
      } else {
        setError('Etkinlik sunucusuna bağlanılamadı.');
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchActivity();
  }, [joinCode]);

  // Optical bench shadow geometry calculation
  const screenX = 500;
  const distLightToObj = Math.max(20, objectX - lightX);
  const distLightToScreen = screenX - lightX;
  const shadowHeight = Math.round(((objectRadius * 2) * distLightToScreen) / distLightToObj);
  const clampedShadow = Math.min(240, Math.max(36, shadowHeight));

  // Force & friction physics calculation
  const frictionMu = surface === 'ice' ? 0.1 : surface === 'wood' ? 0.45 : 0.85;
  const maxFrictionForce = Math.round(massKg * 10 * frictionMu);
  const isMoving = appliedForce > maxFrictionForce;
  const netForce = isMoving ? appliedForce - maxFrictionForce : 0;

  // Evaluate simulation tasks dynamically
  const simKind = activity?.interactivePayload.simulationConfig?.simulationKind;
  const simTasks = useMemo(
    () => activity?.interactivePayload.simulationConfig?.tasks ?? [],
    [activity]
  );

  const completedSimTaskIds = useMemo(() => {
    const done = new Set<string>();
    if (simKind === 'light_shadow') {
      if (shadowHeight >= 160) done.add(simTasks[0]?.id || 't1');
      if (shadowHeight <= 90) done.add(simTasks[1]?.id || 't2');
      if (shadowHeight >= 120 && shadowHeight <= 145) done.add(simTasks[2]?.id || 't3');
    } else if (simKind === 'force_motion') {
      if (surface === 'ice' && massKg >= 4 && isMoving) done.add(simTasks[0]?.id || 'f1');
      if (surface === 'sandpaper' && massKg >= 6 && isMoving) done.add(simTasks[1]?.id || 'f2');
      if (surface === 'wood' && appliedForce > 0 && !isMoving) done.add(simTasks[2]?.id || 'f3');
    } else if (simKind === 'fraction_balance') {
      const leftVal = leftNum / leftDen;
      const rightVal = rightNum / rightDen;
      if (Math.abs(leftVal - rightVal) < 0.001 && leftDen !== rightDen) {
        done.add(simTasks[0]?.id || 'b1');
      }
      if (leftVal > rightVal) done.add(simTasks[1]?.id || 'b2');
      if (Math.abs(leftVal - 0.5) < 0.001 && Math.abs(rightVal - 0.5) < 0.001) {
        done.add(simTasks[2]?.id || 'b3');
      }
    }
    return done;
  }, [simKind, simTasks, shadowHeight, surface, massKg, isMoving, appliedForce, leftNum, leftDen, rightNum, rightDen]);

  const [stickyCompletedSimTasks, setStickyCompletedSimTasks] = useState<string[]>([]);

  useEffect(() => {
    setStickyCompletedSimTasks((prev) => {
      let changed = false;
      const next = new Set(prev);
      completedSimTaskIds.forEach((id) => {
        if (!next.has(id)) {
          next.add(id);
          changed = true;
        }
      });
      return changed ? Array.from(next) : prev;
    });
  }, [completedSimTaskIds]);

  // Matching shuffled right-hand cards
  const shuffledRightPairs = useMemo(() => {
    const pairs = activity?.interactivePayload.matchingPairs || [];
    return [...pairs].sort((a, b) => a.right.localeCompare(b.right));
  }, [activity]);

  function handleMatchClickRight(pairId: string) {
    if (!selectedLeftId || matchedIds.includes(pairId)) return;
    setMatchAttempts((c) => c + 1);
    if (selectedLeftId === pairId) {
      setMatchedIds((prev) => [...prev, pairId]);
      setSelectedLeftId(null);
      setMatchWrongId(null);
    } else {
      setMatchWrongId(pairId);
      setTimeout(() => setMatchWrongId(null), 650);
    }
  }

  function computeScore(): { score: number; maxScore: number; details: string; selectedOption?: string } {
    if (!activity) return { score: 0, maxScore: 100, details: '' };

    if (activity.interactiveType === 'simulation') {
      const total = Math.max(1, simTasks.length);
      const done = stickyCompletedSimTasks.length;
      return {
        score: done,
        maxScore: total,
        details: `${done}/${total} simülasyon görevi tamamlandı`,
      };
    }

    if (activity.interactiveType === 'matching') {
      const total = Math.max(1, activity.interactivePayload.matchingPairs?.length || 0);
      return {
        score: matchedIds.length,
        maxScore: total,
        details: `${matchedIds.length}/${total} eşleştirme (${matchAttempts} deneme)`,
      };
    }

    if (activity.interactiveType === 'scenario') {
      const opts = activity.interactivePayload.scenarioData?.options || [];
      const chosen = opts.find((o) => o.id === selectedScenarioOptId);
      return {
        score: chosen?.isOptimal ? 100 : chosen ? 65 : 0,
        maxScore: 100,
        details: chosen ? `Değer Odağı: ${chosen.valueFocus}` : 'Seçim yapılmadı',
        selectedOption: chosen?.label,
      };
    }

    // Quiz
    const qs = activity.interactivePayload.quizQuestions || [];
    let correct = 0;
    for (const q of qs) {
      if (quizAnswers[q.id] === q.correctIndex) correct++;
    }
    return {
      score: correct,
      maxScore: Math.max(1, qs.length),
      details: `${correct}/${qs.length} doğru yanıt`,
    };
  }

  async function handleSubmitParticipation(e: FormEvent) {
    e.preventDefault();
    if (!activity) return;
    setSubmitting(true);
    const result = computeScore();
    const payload = {
      studentName: studentName.trim() || (isTeacherPreview ? 'Meryem Öğretmen (Önizleme)' : 'Öğrenci'),
      studentNumber: studentNumber.trim() || '000',
      className,
      score: result.score,
      maxScore: result.maxScore,
      selectedOption: result.selectedOption,
      justification: scenarioJustification,
      reflection,
      details: result.details,
    };
    try {
      const res = await fetch(`/api/public/activities/${encodeURIComponent(activity.joinCode)}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (isApiUnavailableResponse(res)) {
        const offlineSaved = offlineSubmitParticipation(activity.joinCode, payload);
        if (offlineSaved) {
          setSubmittedRecord(offlineSaved);
          setSubmissions((prev) => [offlineSaved, ...prev]);
          onSubmissionSuccess?.();
        }
        return;
      }
      const data = await res.json();
      if (res.ok) {
        setSubmittedRecord(data as StudentSubmission);
        setSubmissions((prev) => [data as StudentSubmission, ...prev]);
        onSubmissionSuccess?.();
      }
    } catch {
      const offlineSaved = offlineSubmitParticipation(activity.joinCode, payload);
      if (offlineSaved) {
        setSubmittedRecord(offlineSaved);
        setSubmissions((prev) => [offlineSaved, ...prev]);
        onSubmissionSuccess?.();
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-600">
          Etkileşimli etkinlik yükleniyor...
        </div>
      </div>
    );
  }

  if (error || !activity) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 space-y-4 text-center">
          <div className="font-display text-lg font-bold text-slate-900">Etkinliğe Erişilemedi</div>
          <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
            {error || 'Etkinlik bulunamadı.'}
          </p>
          <button
            type="button"
            onClick={onExit}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg cursor-pointer"
          >
            Ana Ekrana Dön
          </button>
        </div>
      </div>
    );
  }

  // Student Entry Gate
  if (!hasEntered) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-6 h-16 flex items-center justify-between">
          <span className="font-display text-lg font-bold text-slate-900">Maarif Akademi</span>
          <button
            type="button"
            onClick={onExit}
            className="text-xs font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Geri Dön
          </button>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setHasEntered(true);
            }}
            className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8 space-y-5"
          >
            <div>
              <div className="text-xs font-mono font-semibold text-blue-700">
                Katılım Kodu: {activity.joinCode} &middot; {activity.grade} {activity.subject}
              </div>
              <h1 className="font-display text-2xl font-bold text-slate-900 mt-1">
                {activity.title}
              </h1>
              <p className="text-xs text-slate-500 mt-1.5">{activity.outcomeText}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Öğrenci Adı Soyadı
                </label>
                <input
                  type="text"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="Örn: Zeynep Ela Yılmaz"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Okul No</label>
                <input
                  type="text"
                  value={studentNumber}
                  onChange={(e) => setStudentNumber(e.target.value)}
                  placeholder="Örn: 501"
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Şube</label>
                <select
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                >
                  <option>5/A</option>
                  <option>5/B</option>
                  <option>6/A</option>
                  <option>7/A</option>
                  <option>8/A</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4" />
              Etkileşimli Uygulamaya Başla
            </button>
          </form>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar */}
      <header className="bg-white border-b border-slate-200 px-6 h-16 flex items-center justify-between gap-6">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer shrink-0"
            title="Çıkış"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="text-xs text-slate-500 truncate">
              {activity.grade} {activity.subject} &middot; {activity.outcomeCode} &middot; Kod:{' '}
              <span className="font-mono font-semibold text-blue-700">{activity.joinCode}</span>
            </div>
            <h1 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">
              {activity.title}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-600 shrink-0">
          <span className="hidden sm:inline font-medium">
            {studentName || 'Meryem Öğretmen (Sınıf Sunumu)'}
          </span>
          <span className="font-mono tabular-nums inline-flex items-center gap-1.5 text-slate-700">
            <Users className="w-3.5 h-3.5 text-blue-700" />
            {submissions.length} Katılım
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-8">
        {/* Outcome Banner */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-blue-700">
              Türkiye Yüzyılı Maarif Modeli Öğrenme Çıktısı ({activity.outcomeCode})
            </div>
            <p className="text-sm text-slate-800">{activity.outcomeText}</p>
          </div>
          <div className="text-xs text-slate-500 shrink-0">
            Değerler: <strong className="text-slate-700">{activity.maarifComponents.values.join(', ')}</strong>
          </div>
        </div>

        {/* 1. SIMULATION SANDBOX */}
        {activity.interactiveType === 'simulation' && activity.interactivePayload.simulationConfig && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Zone (Interactive Visual Canvas - 7 cols) */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Etkileşimli Deney ve Gözlem Alanı
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setLightX(60);
                    setObjectX(250);
                    setObjectRadius(32);
                    setSurface('wood');
                    setMassKg(4);
                    setAppliedForce(12);
                    setLeftNum(1);
                    setLeftDen(2);
                    setRightNum(2);
                    setRightDen(4);
                  }}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 rounded-md inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Sıfırla
                </button>
              </div>

              <p className="text-xs text-slate-600">
                {activity.interactivePayload.simulationConfig.prompt}
              </p>

              {/* LIGHT & SHADOW SVG */}
              {simKind === 'light_shadow' && (
                <div className="bg-slate-950 rounded-xl p-4 border border-slate-800">
                  <svg viewBox="0 0 560 280" className="w-full h-auto">
                    {/* Optical Bench Floor */}
                    <line x1="20" y1="250" x2="540" y2="250" stroke="#334155" strokeWidth="2" />

                    {/* Light Cone Rays */}
                    <polygon
                      points={`${lightX},135 ${screenX},${135 - clampedShadow / 2} ${screenX},${135 + clampedShadow / 2}`}
                      fill="rgba(250, 204, 21, 0.16)"
                    />
                    <line
                      x1={lightX}
                      y1="135"
                      x2={screenX}
                      y2={135 - clampedShadow / 2}
                      stroke="#FACC15"
                      strokeWidth="1.5"
                      strokeDasharray="4 4"
                    />
                    <line
                      x1={lightX}
                      y1="135"
                      x2={screenX}
                      y2={135 + clampedShadow / 2}
                      stroke="#FACC15"
                      strokeWidth="1.5"
                      strokeDasharray="4 4"
                    />

                    {/* Light Source (Flashlight) */}
                    <g transform={`translate(${lightX - 18}, 122)`}>
                      <rect x="0" y="5" width="26" height="16" rx="3" fill="#E2E8F0" />
                      <polygon points="26,2 34,0 34,26 26,24" fill="#FACC15" />
                    </g>
                    <text x={lightX} y="270" textAnchor="middle" fill="#94A3B8" fontSize="11">
                      Işık ({lightX} cm)
                    </text>

                    {/* Opaque Object */}
                    <circle
                      cx={objectX}
                      cy="135"
                      r={objectRadius}
                      fill="#0EA5E9"
                      stroke="#BAE6FD"
                      strokeWidth="2"
                    />
                    <line
                      x1={objectX}
                      y1={135 + objectRadius}
                      x2={objectX}
                      y2="250"
                      stroke="#475569"
                      strokeWidth="3"
                    />
                    <text x={objectX} y="270" textAnchor="middle" fill="#94A3B8" fontSize="11">
                      Opak Cisim ({objectX} cm)
                    </text>

                    {/* Screen & Shadow */}
                    <rect x={screenX} y="15" width="14" height="235" fill="#CBD5E1" rx="2" />
                    <rect
                      x={screenX - 1}
                      y={135 - clampedShadow / 2}
                      width="16"
                      height={clampedShadow}
                      fill="#020617"
                      stroke="#475569"
                      strokeWidth="1"
                    />
                    <text x={screenX + 7} y="270" textAnchor="middle" fill="#94A3B8" fontSize="11">
                      Perde
                    </text>
                    <text x={screenX - 12} y="30" textAnchor="end" fill="#F8FAFC" fontSize="12" fontWeight="bold">
                      Gölge Boyu: {shadowHeight} px
                    </text>
                  </svg>
                </div>
              )}

              {/* FORCE & FRICTION SVG */}
              {simKind === 'force_motion' && (
                <div className="bg-slate-900 rounded-xl p-4 border border-slate-800 space-y-3">
                  <svg viewBox="0 0 560 230" className="w-full h-auto">
                    {/* Surface Floor */}
                    <rect
                      x="20"
                      y="170"
                      width="520"
                      height="24"
                      rx="4"
                      fill={
                        surface === 'ice'
                          ? '#BAE6FD'
                          : surface === 'wood'
                          ? '#D97706'
                          : '#475569'
                      }
                    />
                    <text x="280" y="214" textAnchor="middle" fill="#CBD5E1" fontSize="12">
                      Zemin: {surface === 'ice' ? 'Buz (Düşük Sürtünme)' : surface === 'wood' ? 'Ahşap (Orta Sürtünme)' : 'Zımpara (Yüksek Sürtünme)'}
                    </text>

                    {/* Block */}
                    <g transform={`translate(${isMoving ? 260 : 120}, ${170 - (40 + massKg * 5)})`}>
                      <rect
                        width={60 + massKg * 4}
                        height={40 + massKg * 5}
                        rx="4"
                        fill="#1D4ED8"
                        stroke="#93C5FD"
                        strokeWidth="2"
                      />
                      <text
                        x={(60 + massKg * 4) / 2}
                        y={(40 + massKg * 5) / 2 + 4}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize="13"
                        fontWeight="bold"
                      >
                        {massKg} kg
                      </text>
                    </g>

                    {/* Applied Force Arrow */}
                    <line
                      x1={isMoving ? 345 : 205}
                      y1="145"
                      x2={(isMoving ? 345 : 205) + Math.min(130, appliedForce * 1.8)}
                      y2="145"
                      stroke="#22C55E"
                      strokeWidth="4"
                    />
                    <text
                      x={(isMoving ? 345 : 205) + 10}
                      y="132"
                      fill="#4ADE80"
                      fontSize="12"
                      fontWeight="bold"
                    >
                      Çekme: {appliedForce} N
                    </text>

                    {/* Friction Arrow */}
                    {appliedForce > 0 && (
                      <>
                        <line
                          x1={isMoving ? 255 : 115}
                          y1="160"
                          x2={(isMoving ? 255 : 115) - Math.min(90, maxFrictionForce * 1.4)}
                          y2="160"
                          stroke="#F87171"
                          strokeWidth="3"
                        />
                        <text x={isMoving ? 250 : 110} y="150" textAnchor="end" fill="#FCA5A5" fontSize="11">
                          Sürtünme Sınırı: {maxFrictionForce} N
                        </text>
                      </>
                    )}
                  </svg>
                  <div className="flex flex-wrap items-center justify-between gap-3 px-2 text-xs text-slate-200 font-mono tabular-nums">
                    <span>
                      Durum:{' '}
                      <strong className={isMoving ? 'text-emerald-400' : 'text-amber-400'}>
                        {isMoving ? 'HAREKET EDİYOR' : 'DURUYOR (Dengelenmiş)'}
                      </strong>
                    </span>
                    <span>Net Kuvvet: {netForce} N</span>
                  </div>
                </div>
              )}

              {/* FRACTION BALANCE SVG / BAR MODEL */}
              {(simKind === 'fraction_balance' || (!simKind || (simKind !== 'light_shadow' && simKind !== 'force_motion'))) && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-5">
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs font-semibold text-slate-700 font-mono tabular-nums">
                      <span>1. Kesir Modeli: {leftNum} / {leftDen}</span>
                      <span>Oran: %{Math.round((leftNum / leftDen) * 100)}</span>
                    </div>
                    <div className="grid gap-1 h-10" style={{ gridTemplateColumns: `repeat(${leftDen}, minmax(0, 1fr))` }}>
                      {Array.from({ length: leftDen }).map((_, idx) => (
                        <div
                          key={idx}
                          className={`rounded border ${
                            idx < leftNum ? 'bg-blue-600 border-blue-700' : 'bg-white border-slate-300'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between text-xs font-semibold text-slate-700 font-mono tabular-nums">
                      <span>2. Kesir Modeli: {rightNum} / {rightDen}</span>
                      <span>Oran: %{Math.round((rightNum / rightDen) * 100)}</span>
                    </div>
                    <div className="grid gap-1 h-10" style={{ gridTemplateColumns: `repeat(${rightDen}, minmax(0, 1fr))` }}>
                      {Array.from({ length: rightDen }).map((_, idx) => (
                        <div
                          key={idx}
                          className={`rounded border ${
                            idx < rightNum ? 'bg-emerald-600 border-emerald-700' : 'bg-white border-slate-300'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="text-center font-mono text-sm font-bold text-slate-900 pt-2 border-t border-slate-200">
                    {Math.abs(leftNum / leftDen - rightNum / rightDen) < 0.001
                      ? `${leftNum}/${leftDen} = ${rightNum}/${rightDen} (DENK KESİRLER)`
                      : leftNum / leftDen > rightNum / rightDen
                      ? `${leftNum}/${leftDen} > ${rightNum}/${rightDen}`
                      : `${leftNum}/${leftDen} < ${rightNum}/${rightDen}`}
                  </div>
                </div>
              )}
            </div>

            {/* Right Zone (Sliders + Interactive Task Checklist - 5 cols) */}
            <div className="lg:col-span-5 space-y-5">
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <h3 className="font-display text-sm font-bold text-slate-900">Değişken Kontrolleri</h3>

                {simKind === 'light_shadow' && (
                  <div className="space-y-4 text-xs">
                    <div>
                      <div className="flex justify-between font-semibold text-slate-700 mb-1 font-mono tabular-nums">
                        <span>Işık Kaynağı Konumu</span>
                        <span>{lightX} cm</span>
                      </div>
                      <input
                        type="range"
                        min={40}
                        max={190}
                        value={lightX}
                        onChange={(e) => setLightX(Number(e.target.value))}
                        className="w-full accent-blue-700"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between font-semibold text-slate-700 mb-1 font-mono tabular-nums">
                        <span>Opak Cisim Konumu</span>
                        <span>{objectX} cm</span>
                      </div>
                      <input
                        type="range"
                        min={215}
                        max={430}
                        value={objectX}
                        onChange={(e) => setObjectX(Number(e.target.value))}
                        className="w-full accent-blue-700"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between font-semibold text-slate-700 mb-1 font-mono tabular-nums">
                        <span>Opak Cisim Yarıçapı</span>
                        <span>{objectRadius} mm</span>
                      </div>
                      <input
                        type="range"
                        min={18}
                        max={48}
                        value={objectRadius}
                        onChange={(e) => setObjectRadius(Number(e.target.value))}
                        className="w-full accent-blue-700"
                      />
                    </div>
                  </div>
                )}

                {simKind === 'force_motion' && (
                  <div className="space-y-4 text-xs">
                    <div>
                      <div className="font-semibold text-slate-700 mb-1.5">Yüzey Türü</div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {([
                          { id: 'ice', label: 'Buz' },
                          { id: 'wood', label: 'Ahşap' },
                          { id: 'sandpaper', label: 'Zımpara' },
                        ] as const).map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => setSurface(s.id)}
                            className={`py-2 px-2 font-semibold border rounded-lg cursor-pointer ${
                              surface === s.id
                                ? 'bg-blue-50 border-blue-600 text-blue-800'
                                : 'bg-white border-slate-200 text-slate-600'
                            }`}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between font-semibold text-slate-700 mb-1 font-mono tabular-nums">
                        <span>Cisim Kütlesi</span>
                        <span>{massKg} kg</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={10}
                        value={massKg}
                        onChange={(e) => setMassKg(Number(e.target.value))}
                        className="w-full accent-blue-700"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between font-semibold text-slate-700 mb-1 font-mono tabular-nums">
                        <span>Dinamometre Çekme Kuvveti</span>
                        <span>{appliedForce} N</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={80}
                        value={appliedForce}
                        onChange={(e) => setAppliedForce(Number(e.target.value))}
                        className="w-full accent-blue-700"
                      />
                    </div>
                  </div>
                )}

                {simKind !== 'light_shadow' && simKind !== 'force_motion' && (
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">1. Pay ({leftNum})</label>
                      <input type="range" min={1} max={leftDen} value={leftNum} onChange={(e) => setLeftNum(Number(e.target.value))} className="w-full accent-blue-700" />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">1. Payda ({leftDen})</label>
                      <input type="range" min={2} max={12} value={leftDen} onChange={(e) => { const v = Number(e.target.value); setLeftDen(v); if (leftNum > v) setLeftNum(v); }} className="w-full accent-blue-700" />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">2. Pay ({rightNum})</label>
                      <input type="range" min={1} max={rightDen} value={rightNum} onChange={(e) => setRightNum(Number(e.target.value))} className="w-full accent-emerald-600" />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">2. Payda ({rightDen})</label>
                      <input type="range" min={2} max={12} value={rightDen} onChange={(e) => { const v = Number(e.target.value); setRightDen(v); if (rightNum > v) setRightNum(v); }} className="w-full accent-emerald-600" />
                    </div>
                  </div>
                )}
              </div>

              {/* Discovery Tasks */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold text-slate-900">Keşif Görevleri</h3>
                  <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums">
                    {stickyCompletedSimTasks.length} / {simTasks.length} Tamamlandı
                  </span>
                </div>

                <div className="space-y-2.5">
                  {simTasks.map((t) => {
                    const isDone = stickyCompletedSimTasks.includes(t.id);
                    return (
                      <div
                        key={t.id}
                        className={`p-3 rounded-lg border text-xs ${
                          isDone
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}
                      >
                        <div className="flex items-start gap-2 font-semibold">
                          {isDone ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          ) : (
                            <HelpCircle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                          )}
                          <span>{t.question}</span>
                        </div>
                        {!isDone && (
                          <div className="text-[11px] text-slate-500 mt-1 pl-6">İpucu: {t.hint}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 2. MATCHING BOARD */}
        {activity.interactiveType === 'matching' && activity.interactivePayload.matchingPairs && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Kavram Eşleştirme Tahtası
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Soldan bir kavram seçin, ardından sağdan karşılık gelen eşini tıklayın.
                </p>
              </div>
              <div className="font-mono text-xs font-semibold text-blue-700 tabular-nums">
                {matchedIds.length} / {activity.interactivePayload.matchingPairs.length} Eşleşti &middot; {matchAttempts} Deneme
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2.5">
                {activity.interactivePayload.matchingPairs.map((pair) => {
                  const matched = matchedIds.includes(pair.id);
                  const selected = selectedLeftId === pair.id;
                  return (
                    <button
                      key={pair.id}
                      type="button"
                      disabled={matched}
                      onClick={() => setSelectedLeftId(pair.id)}
                      className={`w-full text-left p-3.5 rounded-lg border text-sm font-semibold transition-colors cursor-pointer ${
                        matched
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                          : selected
                          ? 'bg-blue-50 border-blue-600 text-blue-900'
                          : 'bg-slate-50 border-slate-200 hover:border-blue-300 text-slate-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span>{pair.left}</span>
                        {matched && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2.5">
                {shuffledRightPairs.map((pair) => {
                  const matched = matchedIds.includes(pair.id);
                  const isWrong = matchWrongId === pair.id;
                  return (
                    <button
                      key={pair.id}
                      type="button"
                      disabled={matched || !selectedLeftId}
                      onClick={() => handleMatchClickRight(pair.id)}
                      className={`w-full text-left p-3.5 rounded-lg border text-sm transition-colors cursor-pointer ${
                        matched
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-medium'
                          : isWrong
                          ? 'bg-red-50 border-red-400 text-red-900'
                          : selectedLeftId
                          ? 'bg-white border-slate-300 hover:border-blue-500 text-slate-800'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span>{pair.right}</span>
                        {isWrong && <XCircle className="w-4 h-4 text-red-600 shrink-0" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* 3. ERDEM-DEĞER-EYLEM SCENARIO STUDIO */}
        {activity.interactiveType === 'scenario' && activity.interactivePayload.scenarioData && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-blue-700">
                Erdem-Değer-Eylem Senaryo Analizi
              </div>
              <p className="text-sm text-slate-800 leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-4">
                {activity.interactivePayload.scenarioData.context}
              </p>
              <h2 className="font-display text-base font-bold text-slate-900 pt-1">
                {activity.interactivePayload.scenarioData.dilemma}
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {activity.interactivePayload.scenarioData.options.map((opt) => {
                const chosen = selectedScenarioOptId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedScenarioOptId(opt.id)}
                    className={`text-left p-4 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                      chosen
                        ? 'bg-blue-50 border-blue-600'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-semibold text-blue-700">{opt.valueFocus}</div>
                    <div className="text-sm font-medium text-slate-900">{opt.label}</div>
                    {chosen && (
                      <div
                        className={`text-xs p-2.5 rounded-lg mt-2 ${
                          opt.isOptimal
                            ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                            : 'bg-amber-50 text-amber-900 border border-amber-200'
                        }`}
                      >
                        {opt.feedback}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Kararının Gerekçesi (Hangi değere göre bu seçimi yaptın?)
              </label>
              <textarea
                rows={2}
                value={scenarioJustification}
                onChange={(e) => setScenarioJustification(e.target.value)}
                placeholder="Düşünceni kısaca açıkla..."
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        )}

        {/* 4. INTERACTIVE QUIZ */}
        {activity.interactiveType === 'quiz' && activity.interactivePayload.quizQuestions && (
          <div className="space-y-4">
            {activity.interactivePayload.quizQuestions.map((q, qIdx) => {
              const selectedOpt = quizAnswers[q.id];
              const answered = selectedOpt !== undefined;
              const isCorrect = answered && selectedOpt === q.correctIndex;
              return (
                <div key={q.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <h3 className="font-display text-base font-bold text-slate-900">
                      {qIdx + 1}. {q.question}
                    </h3>
                    {answered && (
                      <span
                        className={`text-xs font-semibold shrink-0 inline-flex items-center gap-1 ${
                          isCorrect ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {isCorrect ? (
                          <>
                            <CheckCircle2 className="w-4 h-4" /> Doğru
                          </>
                        ) : (
                          <>
                            <XCircle className="w-4 h-4" /> Geliştirilmeli
                          </>
                        )}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt, optIdx) => {
                      const isPicked = selectedOpt === optIdx;
                      const isRightOption = optIdx === q.correctIndex;
                      let cls = 'bg-slate-50 border-slate-200 hover:border-blue-300 text-slate-800';
                      if (answered) {
                        if (isRightOption) cls = 'bg-emerald-50 border-emerald-400 text-emerald-900 font-semibold';
                        else if (isPicked) cls = 'bg-red-50 border-red-400 text-red-900';
                      }
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={answered}
                          onClick={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                          className={`text-left p-3.5 rounded-lg border text-sm transition-colors cursor-pointer ${cls}`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>

                  {answered && (
                    <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3">
                      <strong>Açıklama:</strong> {q.explanation}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Reflection & Submission Card */}
        <form
          onSubmit={handleSubmitParticipation}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              Öz Yansıtma ve Çıkış Kartı
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Etkinlik sonunda öğrendiğin temel bilgiyi veya fark ettiğin bir detayı öğretmeninle paylaş.
            </p>
          </div>

          <textarea
            rows={2}
            value={reflection}
            onChange={(e) => setReflection(e.target.value)}
            placeholder="Bugün bu etkinlikte ne öğrendim?"
            className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg"
            required
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {submittedRecord ? (
              <div className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                Katılımın başarıyla kaydedildi! ({submittedRecord.details})
              </div>
            ) : (
              <div className="text-xs text-slate-500">
                Yanıtların doğrudan Meryem Öğretmen’in canlı etkinlik raporuna iletilir.
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || Boolean(submittedRecord)}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors inline-flex items-center gap-2 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              {submittedRecord
                ? 'Gönderildi'
                : submitting
                ? 'Gönderiliyor...'
                : 'Etkinliği Tamamla ve Gönder'}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
