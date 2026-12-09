import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { loadDatabase, saveDatabase } from './server/store.ts';
import type {
  AnnualPlanItem,
  AttendanceRecord,
  InteractiveActivityType,
  InteractivePayload,
  MaarifActivityPlan,
  ScheduleSlot,
  SimulationKind,
  Student,
  StudentSubmission,
} from './src/types.ts';

dotenv.config();

function resolvePort(): number {
  const portIdx = process.argv.indexOf('--port');
  if (portIdx !== -1 && process.argv[portIdx + 1]) {
    const parsed = Number(process.argv[portIdx + 1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return Number(process.env.PORT) || 3000;
}

const PORT = resolvePort();
const VALID_TEACHER_USER = 'meryem';
const VALID_TEACHER_PASS = '123';
const TOKEN_SECRET = process.env.SESSION_SECRET || 'maarif-akademi-2026-session-key';

function createSessionToken(username: string): string {
  const payload = `${username}:${Date.now()}`;
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('hex');
  return `${Buffer.from(payload).toString('base64url')}.${sig}`;
}

function isValidSessionToken(token: string | null): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  try {
    const payload = Buffer.from(parts[0], 'base64url').toString('utf8');
    const expectedSig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('hex');
    return payload.startsWith(`${VALID_TEACHER_USER}:`) && parts[1] === expectedSig;
  } catch {
    return false;
  }
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

function requireTeacherAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (!isValidSessionToken(token)) {
    res.status(401).json({ error: 'Oturum doğrulanamadı. Lütfen öğretmen girişi yapın.' });
    return;
  }
  next();
}

function generateJoinCode(existingCodes: Set<string>): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 25; attempt++) {
    let suffix = '';
    for (let i = 0; i < 3; i++) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    const candidate = `MRY${suffix}`;
    if (!existingCodes.has(candidate)) {
      return candidate;
    }
  }
  return `MRY${Date.now().toString().slice(-3)}`;
}

async function getGeminiSdk() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY tanımlı değil. Lütfen AI Studio Secrets panelinden API anahtarınızı kontrol edin.');
  }
  const { GoogleGenAI, ThinkingLevel, Type } = await import('@google/genai');
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  return { ai, ThinkingLevel, Type };
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Ensure DB is initialized on startup
  loadDatabase();

  // --- AUTH ROUTES ---
  app.post('/api/auth/login', (req: Request, res: Response) => {
    const { username, password } = req.body as { username?: string; password?: string };
    const cleanUser = (username ?? '').trim().toLowerCase();
    const cleanPass = (password ?? '').trim();

    if (cleanUser === VALID_TEACHER_USER && cleanPass === VALID_TEACHER_PASS) {
      const token = createSessionToken(cleanUser);
      const db = loadDatabase();
      res.json({
        token,
        teacher: db.teacher,
      });
      return;
    }

    res.status(401).json({
      error: 'Kullanıcı adı veya şifre hatalı. (Örnek giriş: meryem / 123)',
    });
  });

  app.post('/api/auth/logout', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/auth/verify', (req: Request, res: Response) => {
    const token = extractToken(req);
    if (!isValidSessionToken(token)) {
      res.status(401).json({ valid: false });
      return;
    }
    const db = loadDatabase();
    res.json({ valid: true, teacher: db.teacher });
  });

  // --- TEACHER WORKSPACE FULL BOOTSTRAP ---
  app.get('/api/teacher/workspace', requireTeacherAuth, (_req: Request, res: Response) => {
    const db = loadDatabase();
    res.json(db);
  });

  // --- SCHEDULE ROUTES ---
  app.post('/api/teacher/schedule', requireTeacherAuth, (req: Request, res: Response) => {
    const body = req.body as Omit<ScheduleSlot, 'id'>;
    if (!body.day || !body.period || !body.className || !body.subject) {
      res.status(400).json({ error: 'Gün, ders saati, sınıf ve ders adı zorunludur.' });
      return;
    }
    const db = loadDatabase();
    const newSlot: ScheduleSlot = {
      id: `sch-${Date.now()}`,
      day: body.day,
      period: Number(body.period),
      timeRange: body.timeRange || '08:30 - 09:10',
      className: body.className.trim(),
      subject: body.subject.trim(),
      room: (body.room || 'Sınıf').trim(),
      linkedPlanId: body.linkedPlanId,
    };
    db.schedule.push(newSlot);
    saveDatabase(db);
    res.status(201).json(newSlot);
  });

  app.delete('/api/teacher/schedule/:id', requireTeacherAuth, (req: Request, res: Response) => {
    const { id } = req.params;
    const db = loadDatabase();
    db.schedule = db.schedule.filter((s) => s.id !== id);
    saveDatabase(db);
    res.json({ ok: true });
  });

  // --- ANNUAL PLAN ROUTES ---
  app.post('/api/teacher/annual-plan', requireTeacherAuth, (req: Request, res: Response) => {
    const body = req.body as Partial<AnnualPlanItem>;
    if (!body.grade || !body.subject || !body.unit || !body.outcomeTitle) {
      res.status(400).json({ error: 'Sınıf, ders, ünite ve öğrenme çıktısı alanları zorunludur.' });
      return;
    }
    const db = loadDatabase();
    const newItem: AnnualPlanItem = {
      id: `plan-${Date.now()}`,
      week: Number(body.week || 1),
      dateRange: body.dateRange || '14 - 18 Aralık 2026',
      grade: body.grade,
      subject: body.subject,
      unit: body.unit,
      outcomeCode: body.outcomeCode || `MRF.${Date.now().toString().slice(-3)}`,
      outcomeTitle: body.outcomeTitle,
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
    db.annualPlan.push(newItem);
    saveDatabase(db);
    res.status(201).json(newItem);
  });

  app.patch('/api/teacher/annual-plan/:id', requireTeacherAuth, (req: Request, res: Response) => {
    const { id } = req.params;
    const patch = req.body as Partial<AnnualPlanItem>;
    const db = loadDatabase();
    const idx = db.annualPlan.findIndex((p) => p.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Yıllık plan kaydı bulunamadı.' });
      return;
    }
    db.annualPlan[idx] = { ...db.annualPlan[idx], ...patch };
    saveDatabase(db);
    res.json(db.annualPlan[idx]);
  });

  // --- STUDENT ROSTER ROUTES ---
  app.post('/api/teacher/students', requireTeacherAuth, (req: Request, res: Response) => {
    const body = req.body as Partial<Student>;
    if (!body.fullName || !body.schoolNumber || !body.className) {
      res.status(400).json({ error: 'Öğrenci adı, okul numarası ve şubesi zorunludur.' });
      return;
    }
    const db = loadDatabase();
    const newStudent: Student = {
      id: `stu-${Date.now()}`,
      schoolNumber: body.schoolNumber.trim(),
      fullName: body.fullName.trim(),
      className: body.className.trim(),
      guardianName: (body.guardianName || 'Veli Bilgisi').trim(),
      guardianPhone: (body.guardianPhone || '-').trim(),
      participationPoints: Number(body.participationPoints ?? 85),
      notes: body.notes?.trim(),
    };
    db.students.push(newStudent);
    saveDatabase(db);
    res.status(201).json(newStudent);
  });

  app.delete('/api/teacher/students/:id', requireTeacherAuth, (req: Request, res: Response) => {
    const { id } = req.params;
    const db = loadDatabase();
    db.students = db.students.filter((s) => s.id !== id);
    saveDatabase(db);
    res.json({ ok: true });
  });

  // --- ATTENDANCE ROUTES ---
  app.post('/api/teacher/attendance', requireTeacherAuth, (req: Request, res: Response) => {
    const body = req.body as Omit<AttendanceRecord, 'id' | 'updatedAt'>;
    if (!body.date || !body.className || !body.records) {
      res.status(400).json({ error: 'Tarih, sınıf ve yoklama kayıtları zorunludur.' });
      return;
    }
    const db = loadDatabase();
    const period = Number(body.period || 1);
    const existingIdx = db.attendance.findIndex(
      (a) => a.date === body.date && a.className === body.className && a.period === period
    );
    const record: AttendanceRecord = {
      id: existingIdx >= 0 ? db.attendance[existingIdx].id : `att-${Date.now()}`,
      date: body.date,
      period,
      className: body.className,
      subject: body.subject || 'Fen Bilimleri',
      records: body.records,
      updatedAt: new Date().toISOString(),
    };

    if (existingIdx >= 0) {
      db.attendance[existingIdx] = record;
    } else {
      db.attendance.unshift(record);
    }
    saveDatabase(db);
    res.json(record);
  });

  // --- MAARIF MODELI ACTIVITY MANAGEMENT & GEMINI GENERATOR ---
  app.post('/api/maarif/generate', requireTeacherAuth, async (req: Request, res: Response) => {
    try {
      const {
        grade,
        subject,
        topic,
        outcomeCode,
        outcomeText,
        interactiveType,
        simulationKind,
        valuesFocus,
        durationMinutes,
      } = req.body as {
        grade: string;
        subject: string;
        topic: string;
        outcomeCode?: string;
        outcomeText?: string;
        interactiveType: InteractiveActivityType;
        simulationKind?: SimulationKind;
        valuesFocus?: string[];
        durationMinutes?: number;
      };

      if (!grade || !subject || !topic) {
        res.status(400).json({ error: 'Sınıf düzeyi, ders adı ve konu başlığı zorunludur.' });
        return;
      }

      const { ai, ThinkingLevel, Type } = await getGeminiSdk();

      const chosenType: InteractiveActivityType = interactiveType || 'quiz';
      const chosenSim: SimulationKind = simulationKind || 'light_shadow';
      const selectedValues = valuesFocus?.length ? valuesFocus.join(', ') : 'Merak, Sorumluluk, Adalet, Saygı';

      const interactiveInstruction =
        chosenType === 'simulation'
          ? `Etkileşimli tür "simulation" (${chosenSim}) olacak. interactivePayload.simulationConfig içinde simulationKind: "${chosenSim}", prompt, targetDescription ve 3 adet somut deney görevi (tasks: id, question, targetRule, hint) üret. targetRule değeri simülasyon değişkenleriyle uyumlu kısa açıklayıcı kural olsun.`
          : chosenType === 'matching'
          ? `Etkileşimli tür "matching" olacak. interactivePayload.matchingPairs dizisi içinde tam 5 adet kavram-açıklama eşleştirme çifti (id, left, right, category) üret.`
          : chosenType === 'scenario'
          ? `Etkileşimli tür "scenario" olacak. interactivePayload.scenarioData içinde gerçekçi bir sınıf/günlük yaşam ikilemi (context, dilemma) ve Erdem-Değer-Eylem temelli 4 seçenek (options: id, label, valueFocus, feedback, isOptimal) üret.`
          : `Etkileşimli tür "quiz" olacak. interactivePayload.quizQuestions dizisi içinde tam 4 adet düşündürücü, bağlam temelli çoktan seçmeli soru (id, question, options[4], correctIndex[0-3], explanation) üret.`;

      const promptText = `
Sen Türkiye Cumhuriyeti Millî Eğitim Bakanlığı'nın "Türkiye Yüzyılı Maarif Modeli" (TYMM) öğretim programları konusunda uzman bir eğitim bilimcisi ve öğretim tasarımcısısın.

Aşağıdaki bilgilere göre hem resmi bir Türkiye Yüzyılı Maarif Modeli Ders Etkinliği Planı hem de öğrencilerin canlı katılacağı etkileşimli uygulama içeriği oluştur. Tüm metinler akıcı, pedagojik açıdan doğru Türkçe olmalıdır.

- Sınıf Düzeyi: ${grade}
- Ders: ${subject}
- Konu / Tema: ${topic}
- Öğrenme Çıktısı Kodu: ${outcomeCode || 'TYMM.1.1'}
- Öğrenme Çıktısı Metni: ${outcomeText || topic + ' konusuna ait temel kavram ve süreçleri çözümler ve günlük yaşama aktarır.'}
- Ders Süresi: ${durationMinutes || 40} dakika
- Öncelikli Erdem-Değer-Eylem Değerleri: ${selectedValues}
- İstenen Etkileşimli Etkinlik Türü: ${chosenType}

${interactiveInstruction}

Lütfen Türkiye Yüzyılı Maarif Modeli'nin şu bileşenlerini eksiksiz doldur:
1. Alan Becerileri, Kavramsal Beceriler, Sosyal-Duygusal Öğrenme Becerileri (SDB), Değerler (Erdem-Değer-Eylem) ve Okuryazarlık Becerileri.
2. Öğrenme-Öğretme Yaşantıları:
   - preAssessment (Temel Kabuller ve Ön Değerlendirme)
   - bridgingAndCuriosity (Köprü Kurma ve Merak Uyandırma)
   - learningPractices (Öğrenme Uygulamaları — keşif, iş birliği ve etkileşimli etkinlik entegrasyonu)
   - assessmentAndReflection (Ölçme, Değerlendirme ve Öz Yansıtma)
3. Farklılaştırma:
   - enrichment (Zenginleştirme)
   - support (Destekleme)
`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: promptText,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              outcomeCode: { type: Type.STRING },
              outcomeText: { type: Type.STRING },
              maarifComponents: {
                type: Type.OBJECT,
                properties: {
                  fieldSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
                  conceptualSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
                  socialEmotionalSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
                  values: { type: Type.ARRAY, items: { type: Type.STRING } },
                  literacySkills: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['fieldSkills', 'conceptualSkills', 'socialEmotionalSkills', 'values', 'literacySkills'],
              },
              learningStages: {
                type: Type.OBJECT,
                properties: {
                  preAssessment: { type: Type.STRING },
                  bridgingAndCuriosity: { type: Type.STRING },
                  learningPractices: { type: Type.STRING },
                  assessmentAndReflection: { type: Type.STRING },
                },
                required: ['preAssessment', 'bridgingAndCuriosity', 'learningPractices', 'assessmentAndReflection'],
              },
              differentiation: {
                type: Type.OBJECT,
                properties: {
                  enrichment: { type: Type.STRING },
                  support: { type: Type.STRING },
                },
                required: ['enrichment', 'support'],
              },
              interactivePayload: {
                type: Type.OBJECT,
                properties: {
                  simulationConfig: {
                    type: Type.OBJECT,
                    properties: {
                      simulationKind: { type: Type.STRING },
                      prompt: { type: Type.STRING },
                      targetDescription: { type: Type.STRING },
                      tasks: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            id: { type: Type.STRING },
                            question: { type: Type.STRING },
                            targetRule: { type: Type.STRING },
                            hint: { type: Type.STRING },
                          },
                          required: ['id', 'question', 'targetRule', 'hint'],
                        },
                      },
                    },
                  },
                  matchingPairs: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        left: { type: Type.STRING },
                        right: { type: Type.STRING },
                        category: { type: Type.STRING },
                      },
                      required: ['id', 'left', 'right'],
                    },
                  },
                  scenarioData: {
                    type: Type.OBJECT,
                    properties: {
                      context: { type: Type.STRING },
                      dilemma: { type: Type.STRING },
                      options: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            id: { type: Type.STRING },
                            label: { type: Type.STRING },
                            valueFocus: { type: Type.STRING },
                            feedback: { type: Type.STRING },
                            isOptimal: { type: Type.BOOLEAN },
                          },
                          required: ['id', 'label', 'valueFocus', 'feedback', 'isOptimal'],
                        },
                      },
                    },
                  },
                  quizQuestions: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        question: { type: Type.STRING },
                        options: { type: Type.ARRAY, items: { type: Type.STRING } },
                        correctIndex: { type: Type.INTEGER },
                        explanation: { type: Type.STRING },
                      },
                      required: ['id', 'question', 'options', 'correctIndex', 'explanation'],
                    },
                  },
                },
              },
            },
            required: ['title', 'outcomeCode', 'outcomeText', 'maarifComponents', 'learningStages', 'differentiation', 'interactivePayload'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Yapay zekâ servisi boş yanıt döndürdü. Lütfen tekrar deneyin.' });
        return;
      }

      const generated = JSON.parse(rawText) as {
        title: string;
        outcomeCode: string;
        outcomeText: string;
        maarifComponents: MaarifActivityPlan['maarifComponents'];
        learningStages: MaarifActivityPlan['learningStages'];
        differentiation: MaarifActivityPlan['differentiation'];
        interactivePayload: InteractivePayload;
      };

      const db = loadDatabase();
      const existingCodes = new Set(db.activities.map((a) => a.joinCode));
      const newActivity: MaarifActivityPlan = {
        id: `act-${Date.now()}`,
        joinCode: generateJoinCode(existingCodes),
        isLive: true,
        createdAt: new Date().toISOString(),
        title: generated.title || topic,
        grade,
        subject,
        durationMinutes: Number(durationMinutes || 40),
        outcomeCode: generated.outcomeCode || outcomeCode || 'TYMM.1.1',
        outcomeText: generated.outcomeText || outcomeText || topic,
        maarifComponents: generated.maarifComponents,
        learningStages: generated.learningStages,
        differentiation: generated.differentiation,
        interactiveType: chosenType,
        interactivePayload: generated.interactivePayload || {},
      };

      db.activities.unshift(newActivity);
      saveDatabase(db);
      res.status(201).json(newActivity);
    } catch (error) {
      console.error('Maarif plan generation failed:', error);
      const message = error instanceof Error ? error.message : 'Etkinlik oluşturulurken beklenmeyen bir hata oluştu.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/teacher/activities', requireTeacherAuth, (req: Request, res: Response) => {
    const body = req.body as Partial<MaarifActivityPlan>;
    if (!body.title || !body.grade || !body.subject) {
      res.status(400).json({ error: 'Etkinlik başlığı, sınıf ve ders bilgileri zorunludur.' });
      return;
    }
    const db = loadDatabase();
    const existingCodes = new Set(db.activities.map((a) => a.joinCode));
    const newActivity: MaarifActivityPlan = {
      id: `act-${Date.now()}`,
      joinCode: generateJoinCode(existingCodes),
      isLive: body.isLive ?? true,
      createdAt: new Date().toISOString(),
      title: body.title,
      grade: body.grade,
      subject: body.subject,
      durationMinutes: Number(body.durationMinutes || 40),
      outcomeCode: body.outcomeCode || 'TYMM.1.1',
      outcomeText: body.outcomeText || body.title,
      maarifComponents: body.maarifComponents || {
        fieldSkills: ['Gözlem ve Çözümleme'],
        conceptualSkills: ['Neden-Sonuç İlişkisi'],
        socialEmotionalSkills: ['İş Birliği'],
        values: ['Sorumluluk', 'Merak'],
        literacySkills: ['Bilgi Okuryazarlığı'],
      },
      learningStages: body.learningStages || {
        preAssessment: 'Ön bilgi yoklama soruları yöneltilir.',
        bridgingAndCuriosity: 'Günlük yaşam bağlantısı kurulur.',
        learningPractices: 'Öğrenciler etkileşimli uygulamaya katılır.',
        assessmentAndReflection: 'Öz değerlendirme ve çıkış kartı alınır.',
      },
      differentiation: body.differentiation || {
        enrichment: 'İleri düzey araştırma görevi verilir.',
        support: 'Rehberli ipuçlarıyla adım adım destek sağlanır.',
      },
      interactiveType: body.interactiveType || 'quiz',
      interactivePayload: body.interactivePayload || {},
    };
    db.activities.unshift(newActivity);
    saveDatabase(db);
    res.status(201).json(newActivity);
  });

  app.patch('/api/teacher/activities/:id', requireTeacherAuth, (req: Request, res: Response) => {
    const { id } = req.params;
    const patch = req.body as Partial<MaarifActivityPlan>;
    const db = loadDatabase();
    const idx = db.activities.findIndex((a) => a.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Etkinlik bulunamadı.' });
      return;
    }
    db.activities[idx] = { ...db.activities[idx], ...patch };
    saveDatabase(db);
    res.json(db.activities[idx]);
  });

  app.delete('/api/teacher/activities/:id', requireTeacherAuth, (req: Request, res: Response) => {
    const { id } = req.params;
    const db = loadDatabase();
    db.activities = db.activities.filter((a) => a.id !== id);
    db.submissions = db.submissions.filter((s) => s.activityId !== id);
    saveDatabase(db);
    res.json({ ok: true });
  });

  // --- PUBLIC STUDENT PORTAL ROUTES ---
  app.get('/api/public/live-activities', (_req: Request, res: Response) => {
    const db = loadDatabase();
    const liveList = db.activities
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
    res.json(liveList);
  });

  app.get('/api/public/activities/:code', (req: Request, res: Response) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const db = loadDatabase();
    const activity = db.activities.find((a) => a.joinCode.toUpperCase() === code);
    if (!activity) {
      res.status(404).json({ error: `"${code}" kodlu bir etkinlik bulunamadı. Öğretmeninizden kodu doğrulayın.` });
      return;
    }
    if (!activity.isLive) {
      res.status(403).json({ error: 'Bu etkinlik şu anda öğretmen tarafından kapatılmıştır.' });
      return;
    }
    const activitySubmissions = db.submissions.filter((s) => s.activityId === activity.id);
    res.json({
      activity,
      stats: {
        participantCount: activitySubmissions.length,
        submissions: activitySubmissions,
      },
    });
  });

  app.post('/api/public/activities/:code/submit', (req: Request, res: Response) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const db = loadDatabase();
    const activity = db.activities.find((a) => a.joinCode.toUpperCase() === code);
    if (!activity) {
      res.status(404).json({ error: 'Etkinlik bulunamadı.' });
      return;
    }
    if (!activity.isLive) {
      res.status(403).json({ error: 'Bu etkinlik artık yanıt kabul etmiyor.' });
      return;
    }

    const body = req.body as Partial<StudentSubmission>;
    if (!body.studentName || !body.className) {
      res.status(400).json({ error: 'Öğrenci adı soyadı ve şubesi zorunludur.' });
      return;
    }

    const submission: StudentSubmission = {
      id: `sub-${Date.now()}`,
      activityId: activity.id,
      joinCode: activity.joinCode,
      studentName: body.studentName.trim(),
      studentNumber: (body.studentNumber || '-').trim(),
      className: body.className.trim(),
      score: Number(body.score ?? 0),
      maxScore: Number(body.maxScore ?? 100),
      selectedOption: body.selectedOption,
      justification: body.justification,
      reflection: (body.reflection || '').trim(),
      details: body.details,
      submittedAt: new Date().toISOString(),
    };

    db.submissions.unshift(submission);
    saveDatabase(db);
    res.status(201).json(submission);
  });

  // --- VITE / STATIC SERVING ---
  function getLatestMtime(targetPath: string): number {
    if (!fs.existsSync(targetPath)) return 0;
    const stat = fs.statSync(targetPath);
    if (!stat.isDirectory()) return stat.mtimeMs;
    let latest = stat.mtimeMs;
    for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name.startsWith('.')) {
        continue;
      }
      const full = path.join(targetPath, entry.name);
      latest = Math.max(latest, getLatestMtime(full));
    }
    return latest;
  }

  const distDir = path.resolve(process.cwd(), 'dist');
  const distIndex = path.join(distDir, 'index.html');
  const hasDistBuild = fs.existsSync(distIndex);
  const distMtime = hasDistBuild ? fs.statSync(distIndex).mtimeMs : 0;
  const latestSrcMtime = hasDistBuild
    ? Math.max(
        getLatestMtime(path.resolve(process.cwd(), 'index.html')),
        getLatestMtime(path.resolve(process.cwd(), 'vite.config.ts')),
        getLatestMtime(path.resolve(process.cwd(), 'src'))
      )
    : Infinity;
  const useStaticDist =
    process.env.NODE_ENV === 'production' ||
    process.env.npm_lifecycle_event === 'start' ||
    (hasDistBuild && distMtime >= latestSrcMtime);

  if (!useStaticDist) {
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.path === '/' || req.path === '/index.html') {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      }
      next();
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.get('/src/main.tsx', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.send(
        "if (!document.querySelector('link[href*=\"maarif-app.css\"]')) {" +
          "var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/assets/maarif-app.css'; document.head.appendChild(l);" +
        "}\nimport '/assets/maarif-app.js';\n"
      );
    });
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );
    app.get('*', (req: Request, res: Response) => {
      if (path.extname(req.path) && !req.path.endsWith('.html')) {
        res.status(404).send('Not found.');
        return;
      }
      if (fs.existsSync(distIndex)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.sendFile(distIndex);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Maarif Akademi server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
