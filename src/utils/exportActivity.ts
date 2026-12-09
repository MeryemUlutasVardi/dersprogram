import type { AnnualPlanItem, AttendanceRecord, MaarifActivityPlan, Student } from '../types.ts';

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob(['\uFEFF' + content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildPrintableHtml(plan: MaarifActivityPlan): string {
  const listItems = (items: string[]) =>
    items.map((item) => `<li>${escapeHtml(item)}</li>`).join('');

  let interactiveSummary = '';
  if (plan.interactiveType === 'simulation' && plan.interactivePayload.simulationConfig) {
    const sim = plan.interactivePayload.simulationConfig;
    interactiveSummary = `
      <p><strong>Etkileşimli Simülasyon Yönergesi:</strong> ${escapeHtml(sim.prompt)}</p>
      <p><strong>Hedef Bilimsel İlke:</strong> ${escapeHtml(sim.targetDescription)}</p>
      <ul>${sim.tasks.map((t) => `<li>${escapeHtml(t.question)} <em>(İpucu: ${escapeHtml(t.hint)})</em></li>`).join('')}</ul>
    `;
  } else if (plan.interactiveType === 'matching' && plan.interactivePayload.matchingPairs) {
    interactiveSummary = `
      <p><strong>Kavram Eşleştirme Çiftleri:</strong></p>
      <ul>${plan.interactivePayload.matchingPairs.map((p) => `<li><strong>${escapeHtml(p.left)}</strong> &harr; ${escapeHtml(p.right)}</li>`).join('')}</ul>
    `;
  } else if (plan.interactiveType === 'scenario' && plan.interactivePayload.scenarioData) {
    const sc = plan.interactivePayload.scenarioData;
    interactiveSummary = `
      <p><strong>Senaryo Bağlamı:</strong> ${escapeHtml(sc.context)}</p>
      <p><strong>İkilem Sorusu:</strong> ${escapeHtml(sc.dilemma)}</p>
      <ul>${sc.options.map((o) => `<li><strong>${escapeHtml(o.valueFocus)}:</strong> ${escapeHtml(o.label)}</li>`).join('')}</ul>
    `;
  } else if (plan.interactiveType === 'quiz' && plan.interactivePayload.quizQuestions) {
    interactiveSummary = `
      <p><strong>Ölçme ve Değerlendirme Soruları:</strong></p>
      <ol>${plan.interactivePayload.quizQuestions.map((q) => `<li>${escapeHtml(q.question)}<br/><em>Doğru Yanıt Açıklaması: ${escapeHtml(q.explanation)}</em></li>`).join('')}</ol>
    `;
  }

  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(plan.title)} - Türkiye Yüzyılı Maarif Modeli Etkinlik Planı</title>
<style>
  body { font-family: "Segoe UI", Arial, sans-serif; color: #0f172a; line-height: 1.55; max-width: 820px; margin: 32px auto; padding: 0 20px; }
  h1 { font-size: 20px; margin-bottom: 4px; color: #1e3a8a; }
  h2 { font-size: 14px; text-transform: uppercase; letter-spacing: 0.04em; color: #334155; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-top: 22px; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
  th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; vertical-align: top; }
  th { background: #f1f5f9; width: 28%; font-weight: 600; }
  ul, ol { margin: 6px 0 12px 18px; padding: 0; font-size: 13px; }
  li { margin-bottom: 4px; }
  .meta { font-size: 12px; color: #475569; margin-bottom: 16px; }
</style>
</head>
<body>
  <h1>TÜRKİYE YÜZYILI MAARİF MODELİ DERS ETKİNLİĞİ PLANI</h1>
  <div class="meta">Etkinlik Başlığı: <strong>${escapeHtml(plan.title)}</strong> &middot; Öğrenci Katılım Kodu: <strong>${escapeHtml(plan.joinCode)}</strong></div>

  <table>
    <tr><th>Ders / Sınıf Düzeyi</th><td>${escapeHtml(plan.subject)} &middot; ${escapeHtml(plan.grade)}</td></tr>
    <tr><th>Süre</th><td>${plan.durationMinutes} Dakika</td></tr>
    <tr><th>Öğrenme Çıktısı (Kazanım)</th><td><strong>${escapeHtml(plan.outcomeCode)}</strong> — ${escapeHtml(plan.outcomeText)}</td></tr>
    <tr><th>Alan Becerileri</th><td><ul>${listItems(plan.maarifComponents.fieldSkills)}</ul></td></tr>
    <tr><th>Kavramsal Beceriler</th><td><ul>${listItems(plan.maarifComponents.conceptualSkills)}</ul></td></tr>
    <tr><th>Sosyal-Duygusal Öğrenme Becerileri</th><td><ul>${listItems(plan.maarifComponents.socialEmotionalSkills)}</ul></td></tr>
    <tr><th>Erdem-Değer-Eylem Çerçevesi</th><td><ul>${listItems(plan.maarifComponents.values)}</ul></td></tr>
    <tr><th>Okuryazarlık Becerileri</th><td><ul>${listItems(plan.maarifComponents.literacySkills)}</ul></td></tr>
  </table>

  <h2>Öğrenme-Öğretme Yaşantıları</h2>
  <table>
    <tr><th>1. Temel Kabuller ve Ön Değerlendirme</th><td>${escapeHtml(plan.learningStages.preAssessment)}</td></tr>
    <tr><th>2. Köprü Kurma ve Merak Uyandırma</th><td>${escapeHtml(plan.learningStages.bridgingAndCuriosity)}</td></tr>
    <tr><th>3. Öğrenme Uygulamaları</th><td>${escapeHtml(plan.learningStages.learningPractices)}</td></tr>
    <tr><th>4. Ölçme, Değerlendirme ve Öz Yansıtma</th><td>${escapeHtml(plan.learningStages.assessmentAndReflection)}</td></tr>
  </table>

  <h2>Farklılaştırma</h2>
  <table>
    <tr><th>Zenginleştirme</th><td>${escapeHtml(plan.differentiation.enrichment)}</td></tr>
    <tr><th>Destekleme</th><td>${escapeHtml(plan.differentiation.support)}</td></tr>
  </table>

  <h2>Etkileşimli Sınıf Uygulaması İçeriği</h2>
  ${interactiveSummary}
</body>
</html>`;
}

export function exportActivityAsWord(plan: MaarifActivityPlan): void {
  const html = buildPrintableHtml(plan);
  const safeName = plan.outcomeCode.replace(/[^a-zA-Z0-9_-]/g, '_');
  triggerDownload(`${safeName}_Maarif_Etkinlik_Plani.doc`, html, 'application/msword;charset=utf-8');
}

export function exportActivityAsHtml(plan: MaarifActivityPlan): void {
  const html = buildPrintableHtml(plan);
  const safeName = plan.outcomeCode.replace(/[^a-zA-Z0-9_-]/g, '_');
  triggerDownload(`${safeName}_Maarif_Etkinlik_Plani.html`, html, 'text/html;charset=utf-8');
}

export function exportActivityAsJson(plan: MaarifActivityPlan): void {
  const safeName = plan.outcomeCode.replace(/[^a-zA-Z0-9_-]/g, '_');
  triggerDownload(`${safeName}_Maarif_Etkinlik.json`, JSON.stringify(plan, null, 2), 'application/json;charset=utf-8');
}

export function exportAttendanceAsCsv(records: AttendanceRecord[], students: Student[]): void {
  const studentMap = new Map(students.map((s) => [s.id, s]));
  const rows = ['Tarih;Ders Saati;Sınıf;Ders;Okul No;Öğrenci Adı Soyadı;Durum'];
  for (const rec of records) {
    for (const [stuId, status] of Object.entries(rec.records)) {
      const stu = studentMap.get(stuId);
      rows.push(
        `${rec.date};${rec.period}. Ders;${rec.className};${rec.subject};${stu?.schoolNumber || '-'};${stu?.fullName || stuId};${status}`
      );
    }
  }
  triggerDownload(`Devamsizlik_Raporu_${new Date().toISOString().slice(0, 10)}.csv`, rows.join('\n'), 'text/csv;charset=utf-8');
}

export function exportAnnualPlanAsCsv(items: AnnualPlanItem[]): void {
  const rows = ['Hafta;Tarih Aralığı;Sınıf;Ders;Ünite;Kazanım Kodu;Öğrenme Çıktısı;Değerler;Durum'];
  for (const item of items) {
    rows.push(
      `${item.week};${item.dateRange};${item.grade};${item.subject};"${item.unit}";${item.outcomeCode};"${item.outcomeTitle.replace(/"/g, '""')}";"${item.values.join(', ')}";${item.status}`
    );
  }
  triggerDownload(`Yillik_Plan_Maarif_Modeli.csv`, rows.join('\n'), 'text/csv;charset=utf-8');
}
