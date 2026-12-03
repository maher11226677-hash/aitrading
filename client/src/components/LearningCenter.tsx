import { useState } from "react";
import { BookOpen, CheckCircle2, ExternalLink, GraduationCap, Link2, LoaderCircle, MessageCircle, Play, ShieldCheck, Users } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import type { Employee } from "./EmployeeProfile";
import type { LearningAssignmentStatus, LearningLesson } from "@shared/learning";

const statusLabels: Record<LearningAssignmentStatus, string> = {
  assigned: "مسندة",
  in_progress: "قيد التطبيق",
  completed: "مكتملة",
  needs_review: "تحتاج مراجعة",
};

export default function LearningCenter({ allowed, employees }: { allowed: boolean; employees: Employee[] }) {
  const utils = trpc.useUtils();
  const [url, setUrl] = useState("https://www.youtube.com/watch?v=mf5OoIynr8A");
  const [title, setTitle] = useState("");
  const [transcript, setTranscript] = useState("");
  const [transcriptRequired, setTranscriptRequired] = useState(false);
  const [transcriptMessage, setTranscriptMessage] = useState("");
  const [draft, setDraft] = useState<{ draftId: string; title: string; summary: string; lessons: LearningLesson[] } | null>(null);
  const [selectedEmployees, setSelectedEmployees] = useState<Record<string, string[]>>({});
  const [ownerNotes, setOwnerNotes] = useState<Record<string, string>>({});
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const library = trpc.company.learning.list.useQuery(undefined, { enabled: allowed, retry: false });
  const analyze = trpc.company.learning.analyzeYouTube.useMutation({
    onSuccess: async result => {
      if (result.status === "transcript_required") {
        setTranscriptRequired(true);
        setTranscriptMessage(result.message);
        if (!title && result.title !== "فيديو YouTube") setTitle(result.title);
        toast.info("الصق التفريغ النصي للمتابعة");
        return;
      }
      setDraft(result);
      toast.success("اكتمل التحليل. راجع الملخص والدروس ثم اعتمد الحفظ.");
    },
    onError: error => toast.error(error.message),
  });
  const saveAnalysis = trpc.company.learning.saveAnalysis.useMutation({
    onSuccess: async () => {
      setDraft(null);
      setTranscriptRequired(false);
      setTranscriptMessage("");
      setTranscript("");
      toast.success("حُفظت المادة بعد اعتمادك.");
      await utils.company.learning.list.invalidate();
    },
    onError: error => toast.error(error.message),
  });
  const assign = trpc.company.learning.assignLesson.useMutation({
    onSuccess: async result => {
      toast.success(result.created ? `تم إسناد الدرس إلى ${result.created} موظف.` : "هذا الدرس مسند مسبقاً إلى الموظفين المختارين.");
      await utils.company.learning.list.invalidate();
    },
    onError: error => toast.error(error.message),
  });
  const update = trpc.company.learning.updateAssignment.useMutation({
    onSuccess: async () => {
      toast.success("تم تحديث متابعة الدرس.");
      await utils.company.learning.list.invalidate();
    },
    onError: error => toast.error(error.message),
  });
  const developer = trpc.company.learning.developerAsk.useMutation({
    onSuccess: result => setAnswer(result.answer),
    onError: error => toast.error(error.message),
  });
  const materials = library.data?.materials ?? [];
  const assignments = library.data?.assignments ?? [];

  function submitLink(withTranscript: boolean) {
    analyze.mutate({ url, ...(title.trim() ? { title: title.trim() } : {}), ...(withTranscript ? { transcript } : {}) });
  }
  function assignLesson(materialId: string, lessonIndex: number) {
    const key = `${materialId}:${lessonIndex}`;
    const employeeIds = selectedEmployees[key] ?? [];
    if (!employeeIds.length) return toast.error("اختر موظفاً واحداً على الأقل.");
    assign.mutate({ materialId, lessonIndex, employeeIds });
  }
  function saveProgress(assignmentId: string, status: LearningAssignmentStatus) {
    const existing = assignments.find(item => item.id === assignmentId);
    update.mutate({ assignmentId, status, ownerNote: ownerNotes[assignmentId] ?? existing?.ownerNote ?? "" });
  }

  if (!allowed) return <section className="panel empty-state"><ShieldCheck size={34} /><h3>مركز التعلم خاص بالمالك</h3><p>سجّل الدخول وفعّل حساب المالك لإضافة المعرفة وإسناد الدروس.</p></section>;

  return <div className="learning-page">
    <section className="panel learning-source-panel">
      <div className="section-heading"><div><h2><Link2 size={17} /> أضف فيديو YouTube</h2><p>يُحفظ التفريغ والملخص والدروس كنص فقط؛ لا يُخزّن ملف الفيديو.</p></div><span className="pill neutral">YouTube أولاً</span></div>
      <div className="learning-form">
        <label>رابط الفيديو<input dir="ltr" type="url" value={url} onChange={event => setUrl(event.target.value)} placeholder="https://www.youtube.com/watch?v=…" /></label>
        <label>عنوان اختياري<input value={title} onChange={event => setTitle(event.target.value)} placeholder="يُستخرج من الفيديو إن أمكن" /></label>
        <button className="primary-button" onClick={() => submitLink(false)} disabled={analyze.isPending || !url.trim()}>
          {analyze.isPending ? <LoaderCircle className="learning-spin" size={16} /> : <Play size={15} />}{analyze.isPending ? "جارٍ التحليل…" : "تحليل الفيديو واستخراج الدروس"}
        </button>
      </div>
      {transcriptRequired && <div className="learning-transcript-fallback">
        <strong>التفريغ النصي غير متاح تلقائياً</strong><p>{transcriptMessage || "قد لا يتيح YouTube captions لهذا الفيديو. ألصق الترجمة أو التفريغ؛ لن نخمن محتوى الفيديو."}</p>
        <label>التفريغ أو الترجمة النصية<textarea value={transcript} onChange={event => setTranscript(event.target.value)} rows={7} maxLength={50000} placeholder="ألصق نص الفيديو هنا (80–50,000 حرف)…" /></label>
        <div className="learning-form-footer"><small>{transcript.length.toLocaleString("ar")} / 50,000 حرف · لا تُحفظ قبل التحليل</small><button className="primary-button" onClick={() => submitLink(true)} disabled={analyze.isPending || transcript.trim().length < 80}>{analyze.isPending ? "جارٍ التحليل…" : "حلّل النص واحفظ الدروس"}</button></div>
      </div>}
      {draft && <div className="learning-draft-review">
        <div className="section-heading"><div><h3>مراجعة قبل الحفظ</h3><p>لم تُحفظ هذه المسودة بعد. راجع المحتوى ثم اعتمده أو اتركه دون حفظ.</p></div><span className="pill neutral">مسودة مؤقتة</span></div>
        <h4>{draft.title}</h4><div className="learning-summary"><strong>الملخص</strong><p>{draft.summary}</p></div>
        <div className="learning-lessons">{draft.lessons.map((lesson, index) => <div className="learning-lesson" key={`draft-${index}`}><div className="learning-lesson-heading"><span>{String(index + 1).padStart(2, "0")}</span><h4>{lesson.title}</h4></div><p><b>الهدف:</b> {lesson.goal}</p><p><b>تطبيق مقترح:</b> {lesson.practice}</p><p><b>دليل الإنجاز:</b> {lesson.evidence}</p></div>)}</div>
        <div className="learning-form-footer"><button className="secondary-button" onClick={() => setDraft(null)} disabled={saveAnalysis.isPending}>إلغاء المسودة</button><button className="primary-button" onClick={() => saveAnalysis.mutate({ draftId: draft.draftId })} disabled={saveAnalysis.isPending}>{saveAnalysis.isPending ? "جارٍ الحفظ…" : "اعتماد وحفظ المادة والدروس"}</button></div>
      </div>}
      <div className="learning-privacy-note"><ShieldCheck size={15} /><span>مصدر المحتوى غير موثوق حتى تراجعه بنفسك. استخراج captions يعتمد على توافرها وسياسات YouTube؛ عند تعذرها يمكنك إدخال التفريغ يدوياً.</span></div>
    </section>

    <section className="panel developer-panel">
      <div className="section-heading"><div><h2><MessageCircle size={17} /> اسأل «المطوّر»</h2><p>يجيب عن الأسئلة ويساعدك على تطبيق الدروس المحفوظة، دون أدوات تداول أو إعادة تدريب النموذج.</p></div><span className="pill neutral">وكيل تعلم</span></div>
      <div className="developer-form"><textarea value={question} onChange={event => setQuestion(event.target.value)} rows={2} maxLength={1200} placeholder="اسأل عن درس أو اطلب شرح فكرة…" /><button className="secondary-button" onClick={() => { setAnswer(""); developer.mutate({ question }); }} disabled={!question.trim() || developer.isPending}>{developer.isPending ? "يفكر…" : "اسأل المطوّر"}</button></div>
      {answer && <div className="developer-answer"><strong>إجابة المطوّر</strong><p>{answer}</p></div>}
    </section>

    <div className="learning-section-title"><div><span className="section-eyebrow">مكتبة خاصة</span><h2><BookOpen size={19} /> مواد التعلم والدروس</h2></div><span className="quiet-text">{materials.length} مادة محفوظة</span></div>
    {library.isLoading ? <section className="panel empty-state"><LoaderCircle className="learning-spin" size={26} /><p>جارٍ تحميل مكتبة التعلم…</p></section> : library.error ? <section className="panel inline-error">تعذر تحميل المكتبة. <button onClick={() => library.refetch()}>إعادة المحاولة</button></section> : !materials.length ? <section className="panel empty-state"><GraduationCap size={34} /><h3>مكتبتك جاهزة لاستقبال أول درس</h3><p>أضف رابط فيديو أعلى الصفحة؛ ستُعرض الدروس هنا قبل إسنادها.</p></section> : materials.map(material => <article className="panel learning-material" key={material.id}>
      <div className="learning-material-header"><div><span className="pill neutral">{material.transcriptSource === "captions" ? "Captions من YouTube" : "تفريغ أُدخل يدوياً"}</span><h3>{material.title}</h3><a href={material.sourceUrl} target="_blank" rel="noreferrer">فتح الفيديو <ExternalLink size={13} /></a></div><time>{new Date(material.createdAt).toLocaleDateString("ar")}</time></div>
      <div className="learning-summary"><strong>الملخص</strong><p>{material.summary}</p></div>
      <div className="learning-lessons">{material.lessons.map((lesson, index) => <div className="learning-lesson" key={`${material.id}-${index}`}>
        <div className="learning-lesson-heading"><span>{String(index + 1).padStart(2, "0")}</span><h4>{lesson.title}</h4></div>
        <p><b>الهدف:</b> {lesson.goal}</p><p><b>تطبيق مقترح:</b> {lesson.practice}</p><p><b>دليل الإنجاز:</b> {lesson.evidence}</p>
        <div className="learning-assign-controls"><label><Users size={14} /> اختر الموظف/الموظفين<select multiple value={selectedEmployees[`${material.id}:${index}`] ?? []} onChange={event => setSelectedEmployees(current => ({ ...current, [`${material.id}:${index}`]: Array.from(event.target.selectedOptions, option => option.value) }))}>{employees.map(employee => <option key={employee.id} value={employee.id}>{employee.name} — {employee.role}</option>)}</select><small>استخدم Ctrl/⌘ لاختيار أكثر من موظف</small></label><button className="secondary-button compact" onClick={() => assignLesson(material.id, index)} disabled={assign.isPending}><Users size={14} /> إسناد الدرس</button></div>
      </div>)}</div>
      <details className="learning-transcript"><summary>عرض التفريغ النصي المحفوظ</summary><p>{material.transcript}</p></details>
    </article>)}

    <section className="panel learning-followup">
      <div className="section-heading"><div><h2><CheckCircle2 size={17} /> متابعة تطبيق الدروس</h2><p>الحالات تسجل متابعتك أنت؛ لا تعني أن الموظف الافتراضي نفّذ العمل مستقلاً.</p></div><span className="pill neutral">{assignments.length} إسناد</span></div>
      {!assignments.length ? <div className="empty-state"><Users size={28} /><p>لا توجد دروس مسندة بعد.</p></div> : <div className="learning-assignment-list">{assignments.map(assignment => <article className="learning-assignment" key={assignment.id}>
        <div className="learning-assignment-main"><strong>{assignment.lessonTitle}</strong><span>{assignment.employeeName}</span><small>{statusLabels[assignment.status]}</small></div>
        <p>{assignment.practice}</p><p className="learning-evidence">دليل الإنجاز: {assignment.evidence}</p>
        <div className="learning-followup-controls"><select value={assignment.status} onChange={event => saveProgress(assignment.id, event.target.value as LearningAssignmentStatus)} aria-label={`حالة ${assignment.lessonTitle}`}>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><input value={ownerNotes[assignment.id] ?? assignment.ownerNote} onChange={event => setOwnerNotes(current => ({ ...current, [assignment.id]: event.target.value }))} placeholder="ملاحظة أو رابط دليل التطبيق (نص)" maxLength={3000} /><button className="secondary-button compact" onClick={() => saveProgress(assignment.id, assignment.status)}>حفظ المتابعة</button></div>
      </article>)}</div>}
    </section>
    <div className="learning-footnote"><ShieldCheck size={14} /> كل السجلات خاصة بحساب المالك. لا يُحفظ ملف الفيديو ولا تُعدّل قاعدة أوامر التداول.</div>
  </div>;
}
