export type DayOfWeek = 'Pazartesi' | 'Salı' | 'Çarşamba' | 'Perşembe' | 'Cuma';

export interface ScheduleSlot {
  id: string;
  day: DayOfWeek;
  period: number;
  timeRange: string;
  className: string;
  subject: string;
  room: string;
  linkedPlanId?: string;
}

export type PlanStatus = 'Planlandı' | 'İşlendi' | 'Ertelendi';

export interface AnnualPlanItem {
  id: string;
  week: number;
  dateRange: string;
  grade: string;
  subject: string;
  unit: string;
  outcomeCode: string;
  outcomeTitle: string;
  processComponents: string[];
  conceptualSkills: string[];
  values: string[];
  literacySkills: string[];
  differentiation: {
    enrichment: string;
    support: string;
  };
  hours: number;
  status: PlanStatus;
  teacherNote?: string;
}

export interface Student {
  id: string;
  schoolNumber: string;
  fullName: string;
  className: string;
  guardianName: string;
  guardianPhone: string;
  participationPoints: number;
  notes?: string;
}

export type AttendanceStatus = 'Var' | 'Yok' | 'Geç' | 'İzinli';

export interface AttendanceRecord {
  id: string;
  date: string;
  period: number;
  className: string;
  subject: string;
  records: Record<string, AttendanceStatus>;
  updatedAt: string;
}

export type InteractiveActivityType = 'simulation' | 'matching' | 'scenario' | 'quiz';

export type SimulationKind =
  | 'light_shadow'
  | 'force_motion'
  | 'fraction_balance'
  | 'ecosystem_balance';

export interface SimulationTask {
  id: string;
  question: string;
  targetRule: string;
  hint: string;
}

export interface MatchingPair {
  id: string;
  left: string;
  right: string;
  category?: string;
}

export interface ScenarioOption {
  id: string;
  label: string;
  valueFocus: string;
  feedback: string;
  isOptimal?: boolean;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface InteractivePayload {
  simulationConfig?: {
    simulationKind: SimulationKind;
    prompt: string;
    targetDescription: string;
    tasks: SimulationTask[];
  };
  matchingPairs?: MatchingPair[];
  scenarioData?: {
    context: string;
    dilemma: string;
    options: ScenarioOption[];
  };
  quizQuestions?: QuizQuestion[];
}

export interface MaarifActivityPlan {
  id: string;
  joinCode: string;
  isLive: boolean;
  createdAt: string;
  title: string;
  grade: string;
  subject: string;
  durationMinutes: number;
  outcomeCode: string;
  outcomeText: string;
  maarifComponents: {
    fieldSkills: string[];
    conceptualSkills: string[];
    socialEmotionalSkills: string[];
    values: string[];
    literacySkills: string[];
  };
  learningStages: {
    preAssessment: string;
    bridgingAndCuriosity: string;
    learningPractices: string;
    assessmentAndReflection: string;
  };
  differentiation: {
    enrichment: string;
    support: string;
  };
  interactiveType: InteractiveActivityType;
  interactivePayload: InteractivePayload;
}

export interface StudentSubmission {
  id: string;
  activityId: string;
  joinCode: string;
  studentName: string;
  studentNumber: string;
  className: string;
  score: number;
  maxScore: number;
  selectedOption?: string;
  justification?: string;
  reflection: string;
  details?: string;
  submittedAt: string;
}

export interface AppDatabase {
  teacher: {
    username: string;
    fullName: string;
    branch: string;
    schoolName: string;
    academicYear: string;
  };
  schedule: ScheduleSlot[];
  annualPlan: AnnualPlanItem[];
  students: Student[];
  attendance: AttendanceRecord[];
  activities: MaarifActivityPlan[];
  submissions: StudentSubmission[];
}
