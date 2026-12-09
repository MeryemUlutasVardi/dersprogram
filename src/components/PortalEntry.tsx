import { useState, type FormEvent } from 'react';
import { ArrowRight, BookOpen, KeyRound, Play, Users } from 'lucide-react';
import type { InteractiveActivityType } from '../types.ts';
import { isApiUnavailableResponse, offlineTeacherLogin } from '../utils/offlineFallback.ts';

export interface LiveActivitySummary {
  id: string;
  joinCode: string;
  title: string;
  grade: string;
  subject: string;
  outcomeCode: string;
  interactiveType: InteractiveActivityType;
  durationMinutes: number;
  participantCount: number;
}

interface PortalEntryProps {
  liveActivities: LiveActivitySummary[];
  initialTab?: 'teacher' | 'student';
  onTeacherLoginSuccess: (token: string, teacherName: string) => void;
  onJoinActivity: (code: string) => void;
}

const TYPE_LABELS: Record<InteractiveActivityType, string> = {
  simulation: 'Etkileşimli Simülasyon',
  matching: 'Kavram Eşleştirme',
  scenario: 'Değer Senaryosu',
  quiz: 'Ölçme Quiz',
};

export function PortalEntry({
  liveActivities,
  initialTab = 'teacher',
  onTeacherLoginSuccess,
  onJoinActivity,
}: PortalEntryProps) {
  const [activeMode, setActiveMode] = useState<'teacher' | 'student'>(initialTab);
  const [username, setUsername] = useState('meryem');
  const [password, setPassword] = useState('123');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);

  async function handleTeacherSubmit(e: FormEvent) {
    e.preventDefault();
    setLoginError(null);
    setIsLoggingIn(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      if (isApiUnavailableResponse(res)) {
        const offline = offlineTeacherLogin(username, password);
        if (offline.ok && offline.token && offline.teacher) {
          onTeacherLoginSuccess(offline.token, offline.teacher.fullName);
        } else {
          setLoginError(offline.error || 'Giriş yapılamadı.');
        }
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || 'Giriş yapılamadı.');
        return;
      }
      onTeacherLoginSuccess(data.token, data.teacher.fullName);
    } catch {
      const offline = offlineTeacherLogin(username, password);
      if (offline.ok && offline.token && offline.teacher) {
        onTeacherLoginSuccess(offline.token, offline.teacher.fullName);
      } else {
        setLoginError(offline.error || 'Sunucuya bağlanılamadı. Lütfen tekrar deneyin.');
      }
    } finally {
      setIsLoggingIn(false);
    }
  }

  function handleStudentCodeSubmit(e: FormEvent) {
    e.preventDefault();
    const cleaned = joinCodeInput.trim().toUpperCase();
    if (!cleaned) {
      setJoinError('Lütfen öğretmeninizin paylaştığı etkinlik kodunu girin.');
      return;
    }
    setJoinError(null);
    onJoinActivity(cleaned);
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="bg-white border-b border-slate-200 px-6 lg:px-10 h-16 flex items-center justify-between gap-8">
        <a href="#top" className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          Maarif Akademi
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => setActiveMode('teacher')}
            className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeMode === 'teacher' ? 'text-blue-700 underline underline-offset-8 decoration-2' : ''
            }`}
          >
            Öğretmen Girişi
          </button>
          <button
            type="button"
            onClick={() => setActiveMode('student')}
            className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeMode === 'student' ? 'text-blue-700 underline underline-offset-8 decoration-2' : ''
            }`}
          >
            Öğrenci Katılımı
          </button>
          <a href="#canli-etkinlikler" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Canlı Etkinlikler
          </a>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setActiveMode(activeMode === 'teacher' ? 'student' : 'teacher')}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {activeMode === 'teacher' ? 'Öğrenci Katılımına Geç' : 'Öğretmen Paneline Dön'}
          </button>
        </div>
      </header>

      {/* Main Split Hero */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 lg:px-10 py-10 space-y-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left: Classroom Photography & Editorial Overview */}
          <div className="lg:col-span-7 flex flex-col justify-between bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="relative h-64 sm:h-72 bg-slate-900 overflow-hidden">
              <img
                src="/src/assets/images/hero_maarif_classroom_1796804674348.jpg"
                alt="Cumhuriyet Ortaokulu sınıf çalışma ortamı"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover opacity-90"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-900/35 to-transparent" />
              <div className="absolute bottom-5 left-6 right-6 text-white">
                <p className="text-xs font-medium text-slate-200 mb-1.5">
                  Türkiye Yüzyılı Maarif Modeli &middot; 2026–2027 Öğretim Dönemi
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-balance leading-tight">
                  Ders Yönetimi ve Canlı Etkileşimli Öğrenme Alanı
                </h1>
              </div>
            </div>

            <div className="p-6 sm:p-8 space-y-6 flex-1 flex flex-col justify-between">
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                Haftalık ders programınızı, ünite bazlı yıllık kazanım planınızı ve öğrenci devamsızlık yoklamalarınızı tek merkezden yönetin. Türkiye Yüzyılı Maarif Modeli’ne uygun etkinlik planları oluşturup dışa aktarın ve öğrencilerinizi canlı simülasyonlara davet edin.
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-200">
                <div>
                  <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums">22 Ders</div>
                  <div className="text-xs text-slate-500 mt-0.5">Haftalık Program</div>
                </div>
                <div>
                  <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums">5 Şube</div>
                  <div className="text-xs text-slate-500 mt-0.5">Kayıtlı Sınıf Listesi</div>
                </div>
                <div>
                  <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums">{liveActivities.length} Aktif</div>
                  <div className="text-xs text-slate-500 mt-0.5">Canlı Etkinlik</div>
                </div>
                <div>
                  <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums">Word / PDF</div>
                  <div className="text-xs text-slate-500 mt-0.5">Resmî Dışa Aktarım</div>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Login / Student Join Card */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between">
            <div>
              {/* Mode Switch Tabs */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg mb-6">
                <button
                  type="button"
                  onClick={() => setActiveMode('teacher')}
                  className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer flex items-center justify-center gap-2 ${
                    activeMode === 'teacher'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Öğretmen Girişi
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMode('student')}
                  className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer flex items-center justify-center gap-2 ${
                    activeMode === 'student'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  Öğrenci Etkinlik Katılımı
                </button>
              </div>

              {activeMode === 'teacher' ? (
                <form onSubmit={handleTeacherSubmit} className="space-y-4">
                  <div>
                    <h2 className="font-display text-xl font-bold text-slate-900">Öğretmen Paneli Girişi</h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Ders programı, yıllık plan, yoklama ve Maarif etkinlik stüdyosuna erişin.
                    </p>
                  </div>

                  <div>
                    <label htmlFor="teacher-username" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Kullanıcı Adı
                    </label>
                    <input
                      id="teacher-username"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="meryem"
                      autoComplete="username"
                      className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                      required
                    />
                  </div>

                  <div>
                    <label htmlFor="teacher-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Şifre
                    </label>
                    <input
                      id="teacher-password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="•••"
                      autoComplete="current-password"
                      className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                      required
                    />
                  </div>

                  {loginError && (
                    <div className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg">
                      {loginError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isLoggingIn}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isLoggingIn ? 'Doğrulanıyor...' : 'Öğretmen Paneline Giriş Yap'}
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <div className="pt-3 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between">
                    <span>Tanımlı Hesap: <strong className="font-mono text-slate-700">meryem</strong> / <strong className="font-mono text-slate-700">123</strong></span>
                    <button
                      type="button"
                      onClick={() => {
                        setUsername('meryem');
                        setPassword('123');
                      }}
                      className="text-blue-700 hover:underline font-medium cursor-pointer"
                    >
                      Bilgileri Doldur
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleStudentCodeSubmit} className="space-y-4">
                  <div>
                    <h2 className="font-display text-xl font-bold text-slate-900">Öğrenci Etkinlik Katılımı</h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Öğretmeninizin paylaştığı 6 haneli etkinlik kodunu girerek etkileşimli uygulamaya başlayın.
                    </p>
                  </div>

                  <div>
                    <label htmlFor="join-code-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Etkinlik Katılım Kodu
                    </label>
                    <input
                      id="join-code-input"
                      type="text"
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      placeholder="Örn: MRY501"
                      className="w-full px-3.5 py-2.5 text-base font-mono font-semibold uppercase tracking-widest bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                    />
                  </div>

                  {joinError && (
                    <div className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg">
                      {joinError}
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    Etkinliğe Katıl
                  </button>

                  <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
                    Kod bilmiyorsanız aşağıdaki açık sınıf etkinliklerinden birini doğrudan seçebilirsiniz.
                  </p>
                </form>
              )}
            </div>

            <div className="mt-6 pt-4 border-t border-slate-200 flex items-center gap-3">
              <img
                src="/src/assets/images/avatar_teacher_meryem_1796804674049.jpg"
                alt="Meryem Ulutaş"
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 truncate">Meryem Ulutaş</div>
                <div className="text-xs text-slate-500 truncate">Fen Bilimleri ve STEM &middot; Cumhuriyet Ortaokulu</div>
              </div>
            </div>
          </div>
        </div>

        {/* Live Interactive Student Activities Section */}
        <section id="canli-etkinlikler" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                Öğrenciler İçin Açık Etkileşimli Etkinlikler
              </h2>
              <p className="text-sm text-slate-600 mt-0.5">
                Şifre gerekmeden doğrudan bir etkinliği seçip adınızla katılabilirsiniz.
              </p>
            </div>
            <div className="text-xs font-mono text-slate-500 tabular-nums">
              {liveActivities.length} Canlı Etkinlik Yayında
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {liveActivities.map((act) => (
              <div
                key={act.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between hover:border-blue-300 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span>
                      {act.grade} &middot; {act.subject}
                    </span>
                    <span className="font-mono font-semibold text-blue-700 tabular-nums">
                      {act.joinCode}
                    </span>
                  </div>

                  <h3 className="font-display text-base font-semibold text-slate-900 leading-snug">
                    {act.title}
                  </h3>

                  <div className="text-xs text-slate-500 flex items-center gap-2">
                    <BookOpen className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{TYPE_LABELS[act.interactiveType]}</span>
                    <span aria-hidden="true">&middot;</span>
                    <span className="tabular-nums">{act.participantCount} Katılım</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onJoinActivity(act.joinCode)}
                  className="mt-5 w-full py-2 px-3 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  Öğrenci Olarak Katıl
                </button>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
