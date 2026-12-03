import { useState } from "react";
import ModalFrame from "./ModalFrame";
import { trpc } from "@/lib/trpc";
import {
  BriefcaseBusiness,
  Check,
  FileText,
  ExternalLink,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";

export type Employee = {
  id: string;
  name: string;
  role: string;
  departmentId: string;
  specialty: string;
  personality: string;
  tasks: string[];
  initials: string;
  color: string;
};

function marketNumber(value: number | null | undefined, digits = 5) {
  return typeof value === "number" && Number.isFinite(value)
    ? new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(
        value
      )
    : "—";
}

function localTime(value: number | null | undefined) {
  return value
    ? new Date(value).toLocaleTimeString("ar", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : "غير متوفر";
}

function sourceTime(value: number | null | undefined) {
  return value
    ? new Date(value * 1000).toLocaleString("ar", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : "غير متوفر";
}

export default function EmployeeProfile({
  employee,
  allowed,
  onClose,
  onChat,
}: {
  employee: Employee;
  allowed: boolean;
  onClose: () => void;
  onChat: () => void;
}) {
  const [tab, setTab] = useState("profile");
  const isGoldAnalyst = employee.id === "gold";
  const isTechnicalAnalyst = employee.id === "technical";
  const isMarketMonitor = employee.id === "monitor";
  const isRiskManager = employee.id === "risk";
  const isTradeAuditor = employee.id === "audit";
  const isStrategyManager = employee.id === "strategy";
  const isGeneralManager = employee.id === "ceo";
  const isNewsAnalyst = employee.id === "news";
  const isMarketAnalyst = isGoldAnalyst || isTechnicalAnalyst;
  const goldAnalysis = trpc.company.marketAnalysis.useQuery(undefined, {
    enabled:
      allowed &&
      (isMarketAnalyst ||
        isMarketMonitor ||
        isRiskManager ||
        isStrategyManager ||
        isNewsAnalyst),
    refetchInterval: 5_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
  const marketFeed = trpc.company.marketFeed.useQuery(undefined, {
    enabled: allowed && isMarketMonitor,
    refetchInterval: 5_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
  const auditLog = trpc.company.audit.useQuery(undefined, {
    enabled: allowed && isTradeAuditor,
    refetchInterval: 10_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
  const companySummary = trpc.company.bootstrap.useQuery(undefined, {
    enabled: allowed && isGeneralManager,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
  const goldNewsStatus = trpc.company.goldNewsStatus.useQuery(undefined, {
    enabled: allowed && isGoldAnalyst,
    retry: false,
  });
  const goldNewsContext = trpc.company.goldNewsContext.useMutation();
  const technicalReports = trpc.company.technicalReports.list.useQuery(undefined, {
    enabled: allowed && (isTechnicalAnalyst || isRiskManager),
    refetchInterval: 10_000,
    retry: false,
  });
  const submitTechnicalReport = trpc.company.technicalReports.submit.useMutation({
    onSuccess: () => { void technicalReports.refetch(); },
  });
  const markTechnicalReportReviewed = trpc.company.technicalReports.markReviewed.useMutation({
    onSuccess: () => { void technicalReports.refetch(); },
  });
  const goldQuote = marketFeed.data?.quotes.find(
    quote => quote.symbol === "XAUUSD"
  );
  const goldCard = goldAnalysis.data?.cards.find(
    card => card.symbol === "XAUUSD"
  );
  const goldDataFresh = Boolean(
    goldAnalysis.data?.connected && goldAnalysis.data?.analysisFresh
  );
  const goldResponsibilityStates = [
    goldDataFresh
      ? "موصول · MT4 Demo ووقت المصدر حديث"
      : "انتظار · لا توجد بيانات تحليل حديثة",
    `جزئي · ATR ${goldCard?.m15 && goldCard?.h1 ? "متاح على M15 وH1" : "بانتظار الشموع"}؛ لا حجم/عمق سوق أو منطقة زمنية موثقة للجلسات`,
    goldNewsStatus.isLoading
      ? "جارٍ التحقق من موجزات RSS الرسمية"
      : !goldNewsStatus.data?.configured
        ? "تعذر التحقق من موجزات RSS الرسمية"
        : "متاح مجاناً عند الطلب · موجزات رسمية، وليست تقويماً كاملاً",
    "البطاقة المشتركة تظهر لمدير المخاطر · لا سجل إحالة مستقل",
  ];
  const statusLabel = isNewsAnalyst
    ? !allowed
      ? "بيانات المالك فقط"
      : goldAnalysis.isLoading
        ? "جارٍ فحص بيانات الذهب"
        : goldAnalysis.error
          ? "تعذر تحديث مرجع الذهب"
          : goldDataFresh
            ? "الذهب محدث · الأخبار غير متاحة"
            : "انتظار · لا توجد تغذية أخبار"
    : isGeneralManager
      ? !allowed
        ? "ملخص المالك فقط"
        : companySummary.isLoading
          ? "جارٍ تحميل حالة الشركة"
          : companySummary.error
            ? "تعذر تحديث الملخص"
            : companySummary.data?.stopped
              ? "إيقاف مسجل · البوابة معطلة"
              : "ملخص الشركة محدث"
      : isStrategyManager
        ? !allowed
          ? "استراتيجية المالك فقط"
          : goldAnalysis.isLoading
            ? "جارٍ فحص القواعد"
            : goldAnalysis.error
              ? "تعذر تحديث القواعد"
              : goldDataFresh
                ? "قواعد XAUUSD محدثة"
                : "بانتظار بيانات حديثة"
        : isTradeAuditor
          ? !allowed
            ? "سجل المالك فقط"
            : auditLog.isLoading
              ? "جارٍ تحميل السجل"
              : auditLog.error
                ? "تعذر تحميل السجل"
                : `${auditLog.data?.length ?? 0} إجراء مسجل`
          : isRiskManager
            ? !allowed
              ? "مراجعة المالك فقط"
              : goldAnalysis.isLoading
                ? "جارٍ فحص الخطة"
                : goldAnalysis.error
                  ? "تعذر تحديث المراجعة"
                  : goldDataFresh && goldCard?.plan
                    ? "خطة يدوية للمراجعة"
                    : goldDataFresh
                      ? "لا توجد خطة صالحة"
                      : "بانتظار بيانات حديثة"
            : isMarketMonitor
              ? !allowed
                ? "مراقبة المالك فقط"
                : marketFeed.isLoading || goldAnalysis.isLoading
                  ? "جارٍ فحص السوق"
                  : marketFeed.error || goldAnalysis.error
                    ? "تعذر تحديث الحالة"
                    : marketFeed.data?.connected &&
                        goldAnalysis.data?.analysisFresh
                      ? "تغذية الذهب حديثة"
                      : marketFeed.data?.connected
                        ? "وقت المصدر لا يتقدم"
                        : "بانتظار تغذية السوق"
              : !isMarketAnalyst
                ? "بانتظار البيانات"
                : !allowed
                  ? "تحليل المالك فقط"
                  : goldAnalysis.isLoading
                    ? "جارٍ جلب البيانات"
                    : goldAnalysis.error
                      ? "تعذر تحديث البيانات"
                      : goldDataFresh
                        ? isTechnicalAnalyst
                          ? "مراجعة XAUUSD محدثة"
                          : "بيانات الذهب محدثة"
                        : "بانتظار بيانات حديثة";

  const tabs = [
    { id: "profile", title: "الملف الوظيفي" },
    { id: "tasks", title: "المسؤوليات" },
    {
      id: "analysis",
      title: isRiskManager
        ? "مراجعة المخاطر"
        : isNewsAnalyst
          ? "سياق الأخبار"
          : isGeneralManager
            ? "ملخص الشركة"
            : isStrategyManager
              ? "الاستراتيجية الحالية"
              : isTradeAuditor
                ? "سجل التدقيق"
                : isMarketMonitor
                  ? "المراقبة"
                  : "التحليلات",
    },
    { id: "results", title: "النتائج" },
    { id: "files", title: "الملفات" },
  ];

  return (
    <ModalFrame
      className="employee-modal"
      title={`ملف ${employee.name}`}
      onClose={onClose}
    >
      <button
        className="modal-close icon-button"
        onClick={onClose}
        aria-label="إغلاق الملف"
      >
        <X size={21} />
      </button>
      <div className="employee-cover">
        <div className="cover-lines" />
        <span className="cover-tag">AI TEAM MEMBER</span>
      </div>
      <div className="employee-profile-head">
        <span className="avatar large" style={{ background: employee.color }}>
          {employee.initials}
        </span>
        <div>
          <h2 id="employee-name">{employee.name}</h2>
          <p>{employee.role}</p>
        </div>
        <span className="status-tag" role="status">
          <span /> {statusLabel}
        </span>
      </div>
      <div className="profile-tabs">
        {tabs.map(t => (
          <button
            key={t.id}
            className={tab === t.id ? "active" : ""}
            onClick={() => setTab(t.id)}
          >
            {t.title}
          </button>
        ))}
      </div>
      <div className="profile-body">
        {tab === "profile" ? (
          <>
            <div className="section-eyebrow">التخصص</div>
            <h3>
              {isGoldAnalyst
                ? "تحليل فني مشروط لبيانات XAUUSD"
                : isTechnicalAnalyst
                  ? "مراجعة فنية لبيانات XAUUSD"
                  : isMarketMonitor
                    ? "مراقبة تغذية XAUUSD وحداثتها"
                    : isRiskManager
                      ? "مراجعة الخطة اليدوية وحدود المخاطر"
                      : isTradeAuditor
                        ? "مراجعة سجل الإجراءات الفعلي"
                        : isStrategyManager
                          ? "قواعد استراتيجية XAUUSD الحالية"
                          : isGeneralManager
                            ? "تنسيق حالة الشركة وسياساتها"
                            : isNewsAnalyst
                              ? "تغطية الأخبار الاقتصادية المؤثرة على الذهب"
                              : employee.specialty}
            </h3>
            <p>
              {isGoldAnalyst
                ? "يعرض بطاقة الخادم الحتمية من بيانات MT4 Demo على M15 وH1، ويُظهر ATR والسبريد المتاحين. لا توجد حالياً بيانات حجم/عمق أو مصدر أخبار موصول، لذلك لا يدّعي تحليل السيولة أو أثر الأخبار أو تصنيف الجلسات."
                : isTechnicalAnalyst
                  ? "يفحص جودة شموع XAUUSD ويعرض بنية قمم/قيعان ومناطق تقريبية محسوبة وصفياً من M15 وH1 عند اكتمال البيانات وحداثتها. المصدر MT4 Demo واحد غير مؤكد مستقلاً؛ النتائج لا تضيف شروط دخول أو توصيات."
                  : isMarketMonitor
                    ? "يتابع وصول دفعات MT4 التجريبية، وحالة حداثة الأسعار، وتقدم وقت المصدر الذي يعتمد عليه تحليل الشموع. لا يصدر إشارات ولا ينفذ صفقات."
                    : isRiskManager
                      ? "يراجع الخطة اليدوية الحالية ونسب المخاطرة الإرشادية. لا يحسب حجم اللوت أو مبلغ الخسارة دون رصيد ومواصفات عقد موثوقة، ولا يملك صلاحية تنفيذ."
                      : isTradeAuditor
                        ? "يعرض أحداث سجل الشركة المحفوظة فعلياً لحساب المالك. السجل يوثق إجراءات المنصة وليس صفقات وسيط أو نتائج تداول."
                        : isStrategyManager
                          ? "يوثق القاعدة الحتمية الوحيدة المستخدمة حالياً: توافق RSI وMACD على M15 وH1، مع وقف ATR وهدف 2R. لا يوجد اختيار آلي بين استراتيجيات متعددة أو سجل اختبار أداء."
                          : isGeneralManager
                            ? "يعرض حالة الهيكل والإعدادات التشغيلية المحفوظة للمالك فقط. لا ينسق قرارات سوقية آلياً ولا يغيّر السياسات أو يرسل أوامر."
                            : isNewsAnalyst
                              ? "لا يوجد مصدر أخبار أو تقويم اقتصادي موصول حالياً؛ لذلك لا يمكن التحقق من الأحداث أو أثرها على XAUUSD."
                              : employee.personality}
            </p>
            <div className="profile-note">
              <ShieldCheck size={19} />
              <span>
                {isGoldAnalyst
                  ? "محلل الذهب موصول ببطاقة XAUUSD الحتمية الحالية من بيانات MT4 Demo. تُعرض المؤشرات والسبريد كبيانات وصفية من المصدر، ولا تُستخدم لإضافة إشارة مستقلة أو ادعاء سيولة/خبر غير متاح. لا ينفذ صفقات."
                  : isTechnicalAnalyst
                    ? "البنية والمناطق وصف آلي من شموع MT4 Demo نفسها؛ مصدر واحد بلا تحقق مستقل، والمناطق تقريبية وليست مستويات تنفيذ أو تأكيداً مستقلاً للإشارة."
                    : isMarketMonitor
                      ? "المراقب يقرأ حالتي استقبال الجسر وتقدم وقت المصدر من واجهات الخادم الحالية. عند توقف المصدر يعرض التحذير بدلاً من وصف البيانات بأنها حية."
                      : isRiskManager
                        ? "المراجعة تستخدم الخطة اليدوية الحتمية الموجودة. نسب 0.5% للفكرة و1% يومياً إرشادية فقط؛ لا تتحول إلى حساب لوت أو ضمان لخسارة نقدية محددة."
                        : isTradeAuditor
                          ? "يقرأ هذا الملف واجهة سجل التدقيق المحمية للمالك فقط. لا يضيف سجلات ولا يستنتج صفقات أو نتائج غير موجودة في السجل."
                          : isStrategyManager
                            ? "البيانات من MT4 Demo لرمز XAUUSD فقط. مؤشرات إضافية كـEMA وBollinger وADX وصفية ولا تدخل في شروط القرار الحالية. الخطة اليدوية لا تُرسل ولا تُنفّذ."
                            : isGeneralManager
                              ? "المصدر هو واجهة ملخص الشركة المحمية في الخادم، وليس تقريراً تنفيذياً أو تدقيقاً مستقلاً. بيانات السوق لا تُعرض في هذا التبويب ولا يصدر هذا الدور توصية."
                              : isNewsAnalyst
                                ? "بطاقة الذهب أدناه مرجع فني فقط وليست مفلترة بالأخبار. لا تتعامل مع أي خطة يدوية على أنها خضعت لفحص أخبار أو تجنب أحداث عالية الخطورة."
                                : "موظف افتراضي محدد الدور. تُعرض المسؤوليات كتعريفات للدور، ولا تعني بحد ذاتها تنفيذ مهام أو تداول."}
              </span>
            </div>
          </>
        ) : tab === "tasks" ? (
          <>
            <p className="quiet-text">
              {isGoldAnalyst
                ? "حالة المسؤوليات أدناه مشتقة من مصادر النظام الحالية؛ المتاح جزئياً لا يعني اكتمال الدور أو وجود مصدر أخبار."
                : isTechnicalAnalyst
                  ? "بدأ فحص جودة الشموع وقراءة وصفية أولية لبنية XAUUSD ومناطقه من M15 وH1؛ المصدر Demo واحد وغير مؤكد مستقلاً. السياق والتوثيق والإحالة تبقى منفصلة."
                  : "هذه مسؤوليات الدور؛ ظهور التحليل في تبويب التحليلات لا يعني أن المسؤوليات الأخرى نُفذت."}
            </p>
            <div className="task-list">
              {employee.tasks.map((task, index) => (
                <div key={task}>
                  <BriefcaseBusiness size={16} />
                  <span>{task}</span>
                  <span className="quiet-text">
                    {isGoldAnalyst && allowed
                      ? (goldResponsibilityStates[index] ?? "غير مبدوءة")
                      : isTechnicalAnalyst && allowed && index === 0
                        ? "جارٍ · فحص بيانات الشموع"
                        : isTechnicalAnalyst && allowed && index === 1
                          ? "جارٍ جزئياً · بنية ومناطق وصفية من مصدر Demo واحد"
                        : isTechnicalAnalyst && allowed && index === 2
                            ? "جارٍ · توثيق سياق البيانات وحدود اليقين"
                            : isTechnicalAnalyst && allowed && index === 3
                              ? technicalReports.isLoading
                                ? "جارٍ تحميل قائمة المراجعة"
                                : technicalReports.error
                                  ? "تعذر التحقق من قائمة المراجعة"
                                  : `مفعلة · ${technicalReports.data?.length ?? 0} تقرير معروض؛ الإرسال يدوي وصريح`
                        : "غير مبدوءة"}
                  </span>
                </div>
              ))}
            </div>
          </>
        ) : tab === "analysis" && isNewsAnalyst ? (
          <section className="analysis-card" aria-live="polite">
            <div className="analysis-card-head">
              <div>
                <strong className="latin">XAUUSD</strong>
                <small>مرجع فني فقط · لا تغذية أخبار موصولة</small>
              </div>
              <span className="pill neutral">الأخبار غير متاحة</span>
            </div>
            {!allowed ? (
              <p className="profile-note">
                بيانات السوق متاحة لحساب المالك فقط.
              </p>
            ) : goldAnalysis.isLoading ? (
              <p className="profile-note">
                <RefreshCw size={16} /> جارٍ تحميل مرجع XAUUSD…
              </p>
            ) : goldAnalysis.error ? (
              <p className="profile-note">
                تعذر تحميل مرجع الذهب.{" "}
                <button
                  className="text-link"
                  onClick={() => goldAnalysis.refetch()}
                >
                  إعادة المحاولة
                </button>
              </p>
            ) : !goldCard ? (
              <p className="profile-note">لا توجد بطاقة XAUUSD متاحة حالياً.</p>
            ) : (
              <>
                <div className="analysis-levels">
                  <div>
                    <small>حالة المرجع الفني</small>
                    <b>
                      {goldDataFresh
                        ? goldCard.status.toUpperCase()
                        : "WAIT · بيانات قديمة"}
                    </b>
                  </div>
                  {goldDataFresh && goldCard.plan ? (
                    <div>
                      <small>خطة يدوية</small>
                      <b>
                        {goldCard.plan.side === "buy"
                          ? "شراء مشروط"
                          : "بيع مشروط"}
                      </b>
                    </div>
                  ) : (
                    <div>
                      <small>الخطة</small>
                      <b>لا توجد خطة حديثة صالحة</b>
                    </div>
                  )}
                  <div>
                    <small>آخر استلام</small>
                    <b>{localTime(goldCard.receivedAt)}</b>
                  </div>
                </div>
                <p className="analysis-reason">{goldCard.reason}</p>
                <div className="profile-note">
                  <ShieldCheck size={17} /> لا توجد خدمة أخبار أو تقويم اقتصادي
                  مرتبطة؛ لذلك لا يمكن تأكيد أحداث قريبة أو قياس أثرها. مرجع
                  التحليل الفني هذا غير مفلتر بالأخبار ولا يتضمن تجنباً آلياً
                  للأحداث عالية الخطورة. لا تُعامل أي خطة على أنها اجتازت مراجعة
                  الأخبار، ولا يُصدر هذا الموظف خبراً أو توصية مستقلة.
                </div>
                <p className="manual-plan-label">
                  MT4 Demo · XAUUSD · قراءة فقط · لا تداول آلي.
                </p>
              </>
            )}
          </section>
        ) : tab === "analysis" && isGeneralManager ? (
          <section className="analysis-card" aria-live="polite">
            <div className="analysis-card-head">
              <div>
                <strong>حالة الشركة</strong>
                <small>ملخص الخادم المحمي · قراءة فقط</small>
              </div>
              <span
                className={`pill ${companySummary.data?.stopped ? "neutral" : "green"}`}
              >
                {companySummary.data?.stopped
                  ? "STOP ALL مسجل"
                  : "Analysis Only"}
              </span>
            </div>
            {!allowed ? (
              <p className="profile-note">ملخص الشركة متاح لحساب المالك فقط.</p>
            ) : companySummary.isLoading ? (
              <p className="profile-note">
                <RefreshCw size={16} /> جارٍ تحميل ملخص الشركة…
              </p>
            ) : companySummary.error ? (
              <p className="profile-note">
                تعذر تحميل الملخص.{" "}
                <button
                  className="text-link"
                  onClick={() => companySummary.refetch()}
                >
                  إعادة المحاولة
                </button>
              </p>
            ) : !companySummary.data ? (
              <p className="profile-note">لم تصل بيانات الملخص بعد.</p>
            ) : (
              <>
                <div className="analysis-levels">
                  <div>
                    <small>الأقسام</small>
                    <b>{companySummary.data.counts.departments}</b>
                  </div>
                  <div>
                    <small>الشخصيات</small>
                    <b>{companySummary.data.counts.employees}</b>
                  </div>
                  <div>
                    <small>وضع المنصة</small>
                    <b>{companySummary.data.status.mode}</b>
                  </div>
                </div>
                <div className="analysis-levels">
                  <div>
                    <small>حالة تغذية السوق</small>
                    <b>
                      {companySummary.data.status.connected
                        ? "متصلة حسب الخادم"
                        : "غير متصلة / قديمة"}
                    </b>
                  </div>
                  <div>
                    <small>بوابة التنفيذ</small>
                    <b>
                      {companySummary.data.status.gatewayEnabled
                        ? "مفعلة"
                        : "معطلة"}
                    </b>
                  </div>
                  <div>
                    <small>حالة الإيقاف</small>
                    <b>
                      {companySummary.data.stopped
                        ? "STOP ALL مسجل"
                        : "لا يوجد إيقاف مسجل"}
                    </b>
                  </div>
                </div>
                <p className="analysis-reason">
                  {companySummary.data.status.execution} · ملخص تنظيمي لحالة
                  النظام كما أعادها الخادم؛ اتصال التغذية لا يعني أن الأسعار
                  تنفيذية أو أن هناك صفقة.
                </p>
                <div className="profile-note">
                  <ShieldCheck size={17} /> عرض فقط كل 30 ثانية. لا يغير هذا
                  الموظف الإعدادات، ولا يتخذ قرارات أو ينفذ صفقات؛ STOP ALL يسجل
                  الإيقاف ويبقي بوابة الأوامر معطلة ولا يغلق تداولات الوسيط.
                </div>
              </>
            )}
          </section>
        ) : tab === "analysis" && isStrategyManager ? (
          <section className="analysis-card" aria-live="polite">
            <div className="analysis-card-head">
              <div>
                <strong className="latin">XAUUSD</strong>
                <small>القاعدة الحتمية الوحيدة · مصدر MT4 Demo</small>
              </div>
              <span className={`pill ${goldDataFresh ? "green" : "neutral"}`}>
                {goldDataFresh ? "بيانات حديثة" : "انتظار"}
              </span>
            </div>
            {!allowed ? (
              <p className="profile-note">
                بيانات الاستراتيجية متاحة لحساب المالك فقط.
              </p>
            ) : goldAnalysis.isLoading ? (
              <p className="profile-note">
                <RefreshCw size={16} /> جارٍ تحميل قواعد ونتيجة XAUUSD…
              </p>
            ) : goldAnalysis.error ? (
              <p className="profile-note">
                تعذر تحميل بيانات القواعد.{" "}
                <button
                  className="text-link"
                  onClick={() => goldAnalysis.refetch()}
                >
                  إعادة المحاولة
                </button>
              </p>
            ) : !goldCard ? (
              <p className="profile-note">
                لا توجد بطاقة XAUUSD في استجابة المحرك.
              </p>
            ) : (
              <>
                <div className="analysis-reason">
                  <b>شرط الشراء:</b> RSI(14) أعلى من 50 وMACD أعلى من خط الإشارة
                  على M15 وH1 معاً.
                  <br />
                  <b>شرط البيع:</b> RSI(14) أقل من 50 وMACD أدنى من خط الإشارة
                  على M15 وH1 معاً؛ خلاف ذلك انتظار.
                </div>
                <div className="analysis-levels">
                  <div>
                    <small>الأطر</small>
                    <b>M15 + H1</b>
                  </div>
                  <div>
                    <small>الوقف عند صدور خطة</small>
                    <b>1.5×ATR(14) على M15</b>
                  </div>
                  <div>
                    <small>الهدف عند صدور خطة</small>
                    <b>2R</b>
                  </div>
                </div>
                <div className="analysis-reason">
                  <b>الحالة الحالية:</b>{" "}
                  {goldDataFresh
                    ? goldCard.status.toUpperCase()
                    : "WAIT — البيانات غير حديثة"}
                  <br />
                  {goldCard.reason}
                </div>
                <div className="chart-meta">
                  <span>آخر استلام: {localTime(goldCard.receivedAt)}</span>
                  <span>وقت المصدر: {sourceTime(goldCard.sourceTime)}</span>
                  <span>
                    حالة التغذية:{" "}
                    {goldAnalysis.data?.connected ? "متصلة" : "قديمة / منقطعة"}
                  </span>
                </div>
                <div className="profile-note">
                  <ShieldCheck size={17} /> هذه مراجعة للقواعد التي ينفذها
                  الخادم بالفعل، وليست استراتيجية مستقلة. لا اختيار بين
                  سكالبينج/يومي/سوينغ، ولا تحسين أو اختبار تاريخي موثوق متصل
                  حالياً؛ لا تُدّعى نتائج أو أفضلية. أي خطة يدوية مشروطة فقط،
                  ولا يوجد تنفيذ تداول.
                </div>
              </>
            )}
          </section>
        ) : tab === "analysis" && isTradeAuditor ? (
          <section className="analysis-card" aria-live="polite">
            <div className="analysis-card-head">
              <div>
                <strong>سجل الإجراءات</strong>
                <small>قاعدة الشركة · حتى 200 حدث أخير</small>
              </div>
              <span
                className={`pill ${auditLog.data?.length ? "green" : "neutral"}`}
              >
                {auditLog.data?.length ?? 0} حدث
              </span>
            </div>
            {!allowed ? (
              <p className="profile-note">سجل التدقيق متاح لحساب المالك فقط.</p>
            ) : auditLog.isLoading ? (
              <p className="profile-note">
                <RefreshCw size={16} /> جارٍ تحميل سجل الإجراءات…
              </p>
            ) : auditLog.error ? (
              <p className="profile-note">
                تعذر تحميل السجل.{" "}
                <button
                  className="text-link"
                  onClick={() => auditLog.refetch()}
                >
                  إعادة المحاولة
                </button>
              </p>
            ) : !auditLog.data?.length ? (
              <p className="profile-note">
                لا توجد أحداث مسجلة حالياً؛ لا يستنتج النظام وجود صفقات أو أعمال
                غير موثقة.
              </p>
            ) : (
              <div className="task-list">
                {auditLog.data.map(event => (
                  <div key={event.id}>
                    <FileText size={16} />
                    <span>
                      <b>{event.action}</b>
                      <br />
                      {event.details}
                      <br />
                      <small>
                        {new Date(event.createdAt).toLocaleString("ar")}
                      </small>
                    </span>
                  </div>
                ))}
              </div>
            )}
            <div className="profile-note">
              <ShieldCheck size={17} /> هذا سجل إجراءات داخل الموقع فقط؛ لا
              يحتوي بالضرورة على تداولات MT4، ولا يقدم أداءً أو أرباحاً أو
              مطابقة صفقات. عرض فقط · لا تعديل للسجلات ولا تنفيذ تداول.
            </div>
          </section>
        ) : tab === "analysis" &&
          (isMarketAnalyst || isMarketMonitor || isRiskManager) ? (
          <section className="analysis-card" aria-live="polite">
            <div className="analysis-card-head">
              <div>
                <strong className="latin">XAUUSD</strong>
                <small>
                  {isRiskManager
                    ? "مراجعة خطة يدوية · MT4 Demo"
                    : isMarketMonitor
                      ? "مراقبة MT4 Demo · قراءة فقط"
                      : `MT4 Demo · قراءة فقط · M15 + H1${isTechnicalAnalyst ? " · مراجعة للمحرك المشترك" : ""}`}
                </small>
              </div>
              {isRiskManager ? (
                <span
                  className={`pill ${goldDataFresh && goldCard?.plan ? "green" : "neutral"}`}
                >
                  {goldDataFresh && goldCard?.plan ? "خطة للمراجعة" : "انتظار"}
                </span>
              ) : isMarketMonitor ? (
                <span
                  className={`pill ${marketFeed.data?.connected ? "green" : "neutral"}`}
                >
                  {marketFeed.data?.connected ? "الجسر يستقبل" : "غير متصل"}
                </span>
              ) : (
                <span
                  className={`pill ${goldCard?.status === "buy" ? "green" : "neutral"}`}
                >
                  {goldCard?.status === "buy"
                    ? "شراء مشروط"
                    : goldCard?.status === "sell"
                      ? "بيع مشروط"
                      : "انتظار"}
                </span>
              )}
            </div>
            {isRiskManager ? (
              !allowed ? (
                <p className="profile-note">
                  مراجعة الخطة متاحة لحساب المالك فقط.
                </p>
              ) : goldAnalysis.isLoading ? (
                <p className="profile-note">
                  <RefreshCw size={16} /> جارٍ تحميل الخطة اليدوية من الخادم…
                </p>
              ) : goldAnalysis.error ? (
                <p className="profile-note">
                  تعذر تحميل الخطة.{" "}
                  <button
                    className="text-link"
                    onClick={() => goldAnalysis.refetch()}
                  >
                    إعادة المحاولة
                  </button>
                </p>
              ) : !goldCard ? (
                <p className="profile-note">
                  لا توجد بطاقة XAUUSD للمراجعة حالياً.
                </p>
              ) : (
                <>
                  <p className="analysis-reason">{goldCard.reason}</p>
                  <div className="chart-meta">
                    <span>
                      حداثة المصدر: {goldDataFresh ? "حديث" : "قديم / غير متصل"}
                    </span>
                    <span>آخر استلام: {localTime(goldCard.receivedAt)}</span>
                    <span>وقت المصدر: {sourceTime(goldCard.sourceTime)}</span>
                  </div>
                  {goldDataFresh && goldCard.plan ? (
                    <>
                      <div className="analysis-levels">
                        <div>
                          <small>الجهة</small>
                          <b>
                            {goldCard.plan.side === "buy"
                              ? "شراء مشروط"
                              : "بيع مشروط"}
                          </b>
                        </div>
                        <div>
                          <small>الدخول المرجعي</small>
                          <b>{marketNumber(goldCard.plan.entryReference, 3)}</b>
                        </div>
                        <div>
                          <small>وقف الخسارة</small>
                          <b>{marketNumber(goldCard.plan.stop, 3)}</b>
                        </div>
                      </div>
                      <div className="analysis-levels">
                        <div>
                          <small>الهدف الحالي</small>
                          <b>
                            {marketNumber(goldCard.plan.target, 3)} ·{" "}
                            {goldCard.plan.rewardRisk}R
                          </b>
                        </div>
                        <div>
                          <small>مخاطرة إرشادية لكل فكرة</small>
                          <b>{goldCard.plan.riskPerIdeaPct}%</b>
                        </div>
                        <div>
                          <small>حد يومي إرشادي</small>
                          <b>{goldCard.plan.dailyRiskCapPct}%</b>
                        </div>
                      </div>
                    </>
                  ) : (
                    <p className="profile-note">
                      لا توجد خطة يدوية حديثة قابلة للمراجعة؛ حالة الموظف
                      انتظار.
                    </p>
                  )}
                  <div className="profile-note">
                    <ShieldCheck size={17} /> لا يُحسب حجم اللوت أو مبلغ الخسارة
                    النقدي: مواصفات قيمة النقطة والعقد والعملة وخطوة اللوت ورصيد
                    الحساب غير متاحة أو غير متحققة. هذه نسب إرشادية وليست ضماناً
                    للحد الأقصى للخسارة.
                  </div>
                  <p className="manual-plan-label">
                    مراجعة فقط · لا فتح أو تعديل أو إغلاق صفقات · لا تداول آلي.
                  </p>
                </>
              )
            ) : isMarketMonitor ? (
              !allowed ? (
                <p className="profile-note">
                  حالة السوق متاحة لحساب المالك فقط.
                </p>
              ) : marketFeed.isLoading || goldAnalysis.isLoading ? (
                <p className="profile-note">
                  <RefreshCw size={16} /> جارٍ التحقق من تغذية الذهب ووقت
                  المصدر…
                </p>
              ) : marketFeed.error || goldAnalysis.error ? (
                <p className="profile-note">
                  تعذر تحميل حالة السوق.{" "}
                  <button
                    className="text-link"
                    onClick={() => {
                      void marketFeed.refetch();
                      void goldAnalysis.refetch();
                    }}
                  >
                    إعادة المحاولة
                  </button>
                </p>
              ) : (
                <>
                  <div className="analysis-levels">
                    <div>
                      <small>استقبال MT4</small>
                      <b>
                        {marketFeed.data?.connected ? "متصل" : "قديم / منقطع"}
                      </b>
                    </div>
                    <div>
                      <small>تقدم وقت المصدر</small>
                      <b>
                        {goldAnalysis.data?.analysisFresh
                          ? "يتقدم"
                          : "متوقف / غير متاح"}
                      </b>
                    </div>
                    <div>
                      <small>آخر استلام</small>
                      <b>{localTime(marketFeed.data?.receivedAt)}</b>
                    </div>
                  </div>
                  <div className="chart-meta">
                    <span>الرمز: XAUUSD</span>
                    <span>
                      وقت مصدر MT4: {sourceTime(goldAnalysis.data?.sourceTime)}
                    </span>
                  </div>
                  {marketFeed.data?.connected &&
                    goldQuote &&
                    !goldQuote.stale && (
                      <div className="analysis-levels">
                        <div>
                          <small>Bid</small>
                          <b>{marketNumber(goldQuote.bid, 3)}</b>
                        </div>
                        <div>
                          <small>Ask</small>
                          <b>{marketNumber(goldQuote.ask, 3)}</b>
                        </div>
                        <div>
                          <small>السبريد</small>
                          <b>
                            {marketNumber(goldQuote.ask - goldQuote.bid, 3)}
                          </b>
                        </div>
                      </div>
                    )}
                  <p className="analysis-reason">
                    {!marketFeed.data?.connected
                      ? "لا توجد دفعة MT4 حديثة خلال حد الاتصال؛ لا تعرض الأسعار السابقة كأنها حية."
                      : !goldAnalysis.data?.analysisFresh
                        ? "الدفعات تصل، لكن وقت المصدر لا يتقدم أو بيانات الشموع غير حديثة؛ لذلك لا يعتمد المحلل على هذه البيانات لإصدار خطة."
                        : "الجسر يستقبل بيانات حديثة ووقت المصدر يتقدم. يراقب هذا الموظف حالة البيانات فقط ولا يصدر توصية تداول."}
                  </p>
                  <div className="profile-note">
                    <ShieldCheck size={17} /> مراقبة تشغيلية فقط: لا تنشئ إشارة
                    ولا ترسل أمراً. تُحدّث الحالة كل خمس ثوانٍ.
                  </div>
                </>
              )
            ) : !allowed ? (
              <p className="profile-note">
                بيانات السوق والتحليل متاحة لحساب المالك فقط.
              </p>
            ) : goldAnalysis.isLoading ? (
              <p className="profile-note">
                <RefreshCw size={16} /> جارٍ تحميل تحليل الذهب من الخادم…
              </p>
            ) : goldAnalysis.error ? (
              <p className="profile-note">
                تعذر تحميل تحليل الذهب.{" "}
                <button
                  className="text-link"
                  onClick={() => goldAnalysis.refetch()}
                >
                  إعادة المحاولة
                </button>
              </p>
            ) : !goldCard ? (
              <p className="profile-note">
                لا توجد بطاقة XAUUSD في استجابة التحليل حالياً.
              </p>
            ) : (
              <>
                <p className="analysis-reason">{goldCard.reason}</p>
                <div className="chart-meta">
                  <span>
                    حالة المصدر:{" "}
                    {goldDataFresh ? "حديث" : "غير حديث أو غير متصل"}
                  </span>
                  <span>آخر استلام: {localTime(goldCard.receivedAt)}</span>
                  <span>وقت المصدر: {sourceTime(goldCard.sourceTime)}</span>
                </div>
                {goldDataFresh && goldCard.quote && (
                  <div className="analysis-levels">
                    <div>
                      <small>Bid</small>
                      <b>{marketNumber(goldCard.quote.bid, 3)}</b>
                    </div>
                    <div>
                      <small>Ask</small>
                      <b>{marketNumber(goldCard.quote.ask, 3)}</b>
                    </div>
                    <div>
                      <small>السبريد · قرينة تكلفة فقط</small>
                      <b>
                        {marketNumber(
                          goldCard.quote.ask - goldCard.quote.bid,
                          3
                        )}
                      </b>
                    </div>
                    <div>
                      <small>خطوة السعر</small>
                      <b>{marketNumber(goldCard.quote.tickSize, 5)}</b>
                    </div>
                  </div>
                )}
                {goldCard.m15 && goldCard.h1 && (
                  <div className="analysis-indicators">
                    {(
                      [
                        ["M15", goldCard.m15],
                        ["H1", goldCard.h1],
                      ] as const
                    ).map(([frame, values]) => (
                      <div className="analysis-frame" key={frame}>
                        <strong>{frame}</strong>
                        <span>
                          RSI(14) <b>{values.rsi14.toFixed(2)}</b>
                        </span>
                        <span>
                          MACD <b>{marketNumber(values.macd, 8)}</b>
                        </span>
                        <span>
                          Signal <b>{marketNumber(values.macdSignal, 8)}</b>
                        </span>
                        <span>
                          ATR(14) <b>{marketNumber(values.atr14, 5)}</b>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {isTechnicalAnalyst && allowed && goldAnalysis.data?.candleQuality && (
                  <section className="analysis-card" aria-label="فحص جودة بيانات الشموع لليان منصور">
                    <div className="analysis-card-head">
                      <div>
                        <strong>فحص جودة شموع XAUUSD</strong>
                        <small>تقرير وصفي من مصدر MT4 Demo · M15 وH1</small>
                      </div>
                      <span className="pill green">بدأ · بيانات واردة</span>
                    </div>
                    <div className="analysis-indicators">
                      {goldAnalysis.data.candleQuality.map(report => (
                        <div className="analysis-frame" key={report.timeframe}>
                          <strong>{report.timeframe}</strong>
                          <span>الشموع: <b>{report.available ? report.barCount : "غير متاحة"}</b></span>
                          <span>الحد الأدنى للتحليل: <b>{report.minimumRequired}</b></span>
                          <span>كفاية العدد: <b>{report.available ? (report.enoughBars ? "نعم" : "غير كافٍ") : "لا بيانات"}</b></span>
                          <span>ترتيب زمني: <b>{report.available ? (report.chronological ? "سليم" : "خلل") : "غير متاح"}</b></span>
                          <span>تكرار الطوابع: <b>{report.duplicateTimestamps ?? "غير متاح"}</b></span>
                          <span>اتساق OHLC: <b>{report.available ? (report.ohlcConsistent ? "سليم" : "خلل") : "غير متاح"}</b></span>
                          <span>فواصل أطول من الإطار: <b>{report.longIntervals ?? "غير متاح"}</b></span>
                          <span>حداثة آخر إغلاق: <b>{report.ageSeconds === null ? "غير متاح" : report.ageSeconds < 0 ? "وقت المصدر أسبق من الإغلاق" : `${Math.round(report.ageSeconds / 60)} دقيقة`}</b></span>
                          <span>ضمن نافذة حداثة المحرك: <b>{report.freshByAnalysisWindow === null ? "غير معلوم" : report.freshByAnalysisWindow ? "نعم" : "لا"}</b></span>
                        </div>
                      ))}
                    </div>
                    <p className="profile-note"><ShieldCheck size={17} /> الفواصل تُعرض كما وردت ولا تُصنّف كشموع مفقودة؛ ساعات الوسيط والمنطقة الزمنية/إغلاقات السوق غير متاحة لتفسيرها. المصدر وسيط ديمو واحد بلا تحقق مستقل. هذا الفحص لا يغيّر الإشارة أو الخطة ولا ينفذ أوامر.</p>
                  </section>
                )}
                {isTechnicalAnalyst && allowed && goldAnalysis.data?.priceStructure && (
                  <section className="analysis-card" aria-label="بنية سعر XAUUSD ومناطقه الفنية">
                    <div className="analysis-card-head">
                      <div>
                        <strong>بنية السعر والمناطق الفنية · XAUUSD</strong>
                        <small>وصف محلي من قمم وقيعان مؤكدة · ليس إشارة تداول</small>
                      </div>
                      <span className="pill neutral">مصدر Demo واحد · غير مؤكد مستقلاً</span>
                    </div>
                    <div className="analysis-indicators">
                      {goldAnalysis.data.priceStructure.map(report => (
                        <div className="analysis-frame" key={report.timeframe}>
                          <strong>{report.timeframe}</strong>
                          {report.available ? (
                            <>
                              <span>البنية: <b>{report.structure === "higher_highs_higher_lows" ? "قمم وقيعان صاعدة" : report.structure === "lower_highs_lower_lows" ? "قمم وقيعان هابطة" : report.structure === "mixed" ? "مختلطة / غير حاسمة" : "ارتكازات غير كافية"}</b></span>
                              <span>آخر إغلاق: <b>{marketNumber(report.lastClose, 3)}</b></span>
                              <span>آخر قمة محورية: <b>{marketNumber(report.recentSwingHigh, 3)}</b></span>
                              <span>آخر قاع محوري: <b>{marketNumber(report.recentSwingLow, 3)}</b></span>
                              <span>مناطق مقاومة تقريبية: <b>{report.resistance.length ? report.resistance.map(zone => `${marketNumber(zone.low, 3)}–${marketNumber(zone.high, 3)} (${zone.pivotCount})`).join(" · ") : "غير كافية"}</b></span>
                              <span>مناطق دعم تقريبية: <b>{report.support.length ? report.support.map(zone => `${marketNumber(zone.low, 3)}–${marketNumber(zone.high, 3)} (${zone.pivotCount})`).join(" · ") : "غير كافية"}</b></span>
                            </>
                          ) : <span>{report.reason}</span>}
                        </div>
                      ))}
                    </div>
                    <p className="profile-note"><ShieldCheck size={17} /> احتُسبت الارتكازات بعد شمعتين تأكيد على كل جانب، وجُمعت النقاط المتقاربة بمقياس نطاق آخر 14 شمعة. المصدر الحالي تغذية وسيط MT4 Demo واحدة لا يوجد لها تحقق مستقل؛ هذه قراءة أولية غير مؤكدة، ولا تغيّر حالة BUY/SELL/WAIT أو الوقف والهدف، ولا ترسل أوامر.</p>
                  </section>
                )}
                {isTechnicalAnalyst && allowed && goldAnalysis.data && (
                  <section className="analysis-card" aria-label="توثيق السياق الفني وحدود عدم اليقين">
                    <div className="analysis-card-head">
                      <div>
                        <strong>توثيق السياق الفني وحدود عدم اليقين</strong>
                        <small>XAUUSD · سجل سياق لحظي للمراجعة</small>
                      </div>
                      <span className={`pill ${goldDataFresh ? "green" : "neutral"}`}>
                        {goldDataFresh ? "وقت المصدر حديث" : "قديم / غير مكتمل"}
                      </span>
                    </div>
                    <div className="chart-meta">
                      <span>المصدر: MT4 Demo EA · وسيط واحد</span>
                      <span>وقت المصدر: {sourceTime(goldAnalysis.data.sourceTime)}</span>
                      <span>آخر استلام: {localTime(goldAnalysis.data.receivedAt)}</span>
                    </div>
                    <div className="analysis-reason">
                      <b>المشاهدات المشتقة:</b>
                      {goldAnalysis.data.priceStructure.map(report => (
                        <div key={report.timeframe}>
                          <b>{report.timeframe}:</b>{" "}
                          {report.available
                            ? `${report.barsAnalyzed} شمعة؛ ${report.structure === "higher_highs_higher_lows" ? "قمم وقيعان صاعدة" : report.structure === "lower_highs_lower_lows" ? "قمم وقيعان هابطة" : report.structure === "mixed" ? "بنية مختلطة" : "ارتكازات غير كافية للتصنيف"}؛ آخر إغلاق ${marketNumber(report.lastClose, 3)}.`
                            : report.reason}
                        </div>
                      ))}
                      <div><b>حالة محرك الإشارة:</b> {goldCard?.status?.toUpperCase() ?? "غير متاحة"}؛ هذه القيمة صادرة عن القاعدة الحتمية الحالية وليست استنتاجاً من تقرير السياق.</div>
                    </div>
                    <div className="profile-note">
                      <ShieldCheck size={17} /> حدّ اليقين: تغذية وسيط Demo واحدة بلا تحقق مستقل من مصدر ثانٍ؛ لا حجم تداول أو عمق سوق أو دفتر أوامر؛ تقويم جلسات الوسيط والمنطقة الزمنية غير متاحين؛ وفواصل الشموع لا تثبت وحدها وجود شموع مفقودة. توصيف البنية آلي محلي (قمم/قيعان على نافذة 5 شموع ومناطق تجميع تقريبية)، وليس قراءة بشرية أو توقعاً أو ضماناً. لا يدخل في BUY/SELL/WAIT ولا يغير الوقف أو الهدف. هذه لقطة متجددة للعرض وليست أرشيف تقارير محفوظاً.
                    </div>
                  </section>
                )}
                {allowed && (isTechnicalAnalyst || isRiskManager) && (
                  <section className="analysis-card" aria-label="تقارير XAUUSD المحفوظة للمراجعة البشرية">
                    <div className="analysis-card-head">
                      <div>
                        <strong>{isTechnicalAnalyst ? "تسليم مخرجات ليان للمراجعة" : "تقارير XAUUSD الواردة للمراجعة"}</strong>
                        <small>تقرير سياق موثق · المراجع المحدد: مدير المخاطر · لا تداول</small>
                      </div>
                      <span className="pill neutral">{technicalReports.data?.length ?? 0} سجل معروض</span>
                    </div>
                    {isTechnicalAnalyst && (
                      <>
                        <p className="analysis-reason">يرسل الزر لقطة الخادم الحالية فقط: مصدر ووقت الاستلام، حداثة التغذية، فحص الشموع M15 وH1، وبنية السعر والمناطق المتاحة وحدود البيانات. عند غياب البيانات يُحفظ غيابها صراحةً، ولا يُرفق التقرير بخطة أو إشارة تداول.</p>
                        <button
                          className="primary-button"
                          type="button"
                          disabled={!goldAnalysis.data || submitTechnicalReport.isPending}
                          onClick={() => submitTechnicalReport.mutate()}
                        >
                          {submitTechnicalReport.isPending ? "جارٍ حفظ التقرير…" : "إرسال لقطة XAUUSD للمراجعة"}
                        </button>
                        {submitTechnicalReport.error && <p className="profile-note" role="alert">تعذر حفظ التقرير؛ لم يتم الإرسال. {submitTechnicalReport.error.message}</p>}
                      </>
                    )}
                    {technicalReports.isLoading ? (
                      <p className="profile-note"><RefreshCw size={16} /> جارٍ تحميل تقارير المراجعة…</p>
                    ) : technicalReports.error ? (
                      <p className="profile-note">تعذر تحميل سجل التقارير. <button className="text-link" type="button" onClick={() => void technicalReports.refetch()}>إعادة المحاولة</button></p>
                    ) : !technicalReports.data?.length ? (
                      <p className="profile-note">لا توجد تقارير مرسلة بعد. لن يُحفظ شيء حتى تضغط زر الإرسال صراحةً.</p>
                    ) : (
                      <div className="task-list">
                        {technicalReports.data.map(report => (
                          <div key={report.id}>
                            <FileText size={16} />
                            <span>
                              <b>XAUUSD · {report.status === "pending_review" ? "بانتظار المراجعة" : "تم تسجيل المراجعة"}</b>
                              <br />
                              المصدر {report.payload.source} · {report.payload.sourceStatus === "connected_fresh" ? "متصل ووقت المصدر حديث" : report.payload.sourceStatus === "connected_source_stale" ? "متصل لكن وقت المصدر غير حديث" : "غير متصل / قديم"}
                              <br />
                              وقت المصدر: {sourceTime(report.payload.sourceTime)} · آخر استلام: {localTime(report.payload.receivedAt)}
                              <br />
                              {report.payload.candleQuality.map(item => `${item.timeframe}: ${item.available ? `${item.barCount} شمعة · ${item.enoughBars ? "عدد كافٍ" : "عدد غير كافٍ"}` : "الشموع غير متاحة"}`).join(" · ")}
                              <br />
                              {report.payload.priceStructure.map(item => `${item.timeframe}: ${item.available ? item.structure === "higher_highs_higher_lows" ? "بنية صاعدة" : item.structure === "lower_highs_lower_lows" ? "بنية هابطة" : item.structure === "mixed" ? "بنية مختلطة" : "ارتكازات غير كافية" : "البنية غير متاحة"}`).join(" · ")}
                              <br />
                              <small>أُرسل في {new Date(report.createdAt).toLocaleString("ar")}{report.reviewedAt ? ` · سُجلت المراجعة في ${new Date(report.reviewedAt).toLocaleString("ar")}` : ""}</small>
                            </span>
                            {isRiskManager && report.status === "pending_review" && (
                              <button
                                className="text-link"
                                type="button"
                                disabled={markTechnicalReportReviewed.isPending}
                                onClick={() => markTechnicalReportReviewed.mutate({ reportId: report.id })}
                              >
                                تسجيل المراجعة
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    {markTechnicalReportReviewed.error && <p className="profile-note" role="alert">تعذر تسجيل المراجعة؛ لم تتغير حالة التقرير. {markTechnicalReportReviewed.error.message}</p>}
                    <p className="profile-note"><ShieldCheck size={17} /> الشخصيات الافتراضية لا تملك حسابات مستقلة؛ زر «تسجيل المراجعة» يسجل إجراء المالك من واجهة دور مدير المخاطر، ولا يمثل مراجعة مستقلة أو اعتماد صفقة. لا تصدر هذه الوظيفة BUY/SELL/WAIT أو أسعار دخول/وقف/هدف ولا ترسل أو تنفذ أوامر.</p>
                  </section>
                )}
                {goldDataFresh && goldCard.plan && (
                  <>
                    <div className="analysis-levels">
                      <div>
                        <small>دخول مرجعي · غير تنفيذي</small>
                        <b>{marketNumber(goldCard.plan.entryReference, 3)}</b>
                      </div>
                      <div>
                        <small>وقف · 1.5×ATR M15</small>
                        <b>{marketNumber(goldCard.plan.stop, 3)}</b>
                      </div>
                      <div>
                        <small>هدف · {goldCard.plan.rewardRisk}R</small>
                        <b>{marketNumber(goldCard.plan.target, 3)}</b>
                      </div>
                    </div>
                    <p className="manual-plan-label">
                      خطة يدوية مقترحة فقط؛ غير مرسلة وغير منفذة. لا يحسب النظام
                      حجم اللوت لغياب مواصفات عقد موثقة.
                    </p>
                  </>
                )}
                <div className="profile-note">
                  <ShieldCheck size={17} />
                  {isTechnicalAnalyst
                    ? "مراجعة هذا الموظف تعرض نتائج محرك RSI/MACD الحتمي نفسه؛ لا تمثل إشارة ثانية مستقلة. المصدر وسيط تجريبي واحد، والبيانات القديمة أو الناقصة تعني انتظاراً. لا تنفيذ ولا ضمان للنتائج."
                    : "مصدر واحد تجريبي. الإشارة من قواعد RSI/MACD الحتمية على M15 وH1؛ عند قدم البيانات أو نقصها تكون النتيجة انتظار. هذا ليس تنفيذاً أو ضماناً للنتائج."}
                </div>
                {isGoldAnalyst && (
                  <section className="analysis-card" aria-label="سياق الأخبار الرسمية المرتبط بتحليل الذهب">
                    <div className="analysis-card-head">
                      <div>
                        <strong>سياق الأخبار الرسمي لتحليل XAUUSD</strong>
                        <small>عناوين RSS مجانية عند الطلب · سياق بجوار الإشارة، لا يدخل في حسابها</small>
                      </div>
                      <span className={`pill ${goldNewsStatus.data?.configured ? "green" : "neutral"}`}>
                        {goldNewsStatus.isLoading
                          ? "موجزات RSS"
                          : goldNewsStatus.data?.configured
                            ? "RSS رسمي مجاني"
                            : "غير متاح"}
                      </span>
                    </div>
                    <button
                      className="primary-button"
                      type="button"
                      disabled={!goldNewsStatus.data?.configured || goldNewsContext.isPending}
                      onClick={() => goldNewsContext.mutate()}
                    >
                      {goldNewsContext.isPending ? <RefreshCw size={16} /> : <Search size={16} />}
                      {goldNewsContext.isPending ? "جارٍ جلب الموجزات…" : "حدّث الأخبار الرسمية بجوار التحليل"}
                    </button>
                    {!goldNewsStatus.data?.configured && !goldNewsStatus.isLoading && (
                      <p className="analysis-reason">يعرض هذا القسم موجزات RSS رسمية مجانية فقط؛ لا يُستخدم بحث Gemini.</p>
                    )}
                    {goldNewsContext.error && (
                      <p className="analysis-reason" role="alert">{goldNewsContext.error.message}</p>
                    )}
                    {goldNewsContext.data && (
                      <div className="analysis-reason" aria-live="polite">
                        <p><b>آخر جلب:</b> {new Date(goldNewsContext.data.checkedAt).toLocaleString("ar", { dateStyle: "medium", timeStyle: "short" })}</p>
                        <p><b>ارتباط التحليل:</b> هذه العناوين مرجع سياقي بجوار قراءة RSI/MACD على M15 وH1 فقط؛ لا تُستنتج منها معنويات أو حركة سعر، ولا تغيّر BUY/SELL/WAIT أو مستويات الوقف والهدف.</p><p>مصادر رسمية محددة وليست متابعة شاملة أو تقويماً اقتصادياً كاملاً.</p>
                        <ul>{goldNewsContext.data.feeds.map(feed => <li key={feed.source}>{feed.source}: {feed.successful ? `تم الجلب (${feed.items})` : "تعذر الجلب"}</li>)}</ul>
                        {goldNewsContext.data.items.map(item => (
                          <article key={item.url} style={{ marginBlock: 12 }}>
                            <a href={item.url} target="_blank" rel="noopener noreferrer"><strong>{item.title}</strong> <ExternalLink size={13} aria-hidden="true" /></a>
                            <p>{item.source} · {item.publishedAt ? new Date(item.publishedAt).toLocaleString("ar", { dateStyle: "medium", timeStyle: "short" }) : "التاريخ غير متوفر في الموجز"}</p>
                            {item.summary && <p>{item.summary}</p>}
                          </article>
                        ))}
                        {!goldNewsContext.data.items.length && <p>لم تُعِد الموجزات مواد ضمن فترة العرض الحالية.</p>}
                      </div>
                    )}
                    <p className="profile-note">
                      <ShieldCheck size={17} /> تجميع مجاني عند الطلب لعناوين الموجزات الرسمية المتاحة فقط؛ ليس بحثاً شاملاً أو تقويماً اقتصادياً كاملاً، ولا يضمن رصد كل حدث عالي الخطورة. لا تستنتج منه توصية أو تغييراً في BUY/SELL/WAIT أو الوقف والهدف؛ تحقق من المصدر وأحل ما يلزم لإدارة المخاطر.
                    </p>
                  </section>
                )}
              </>
            )}
          </section>
        ) : (
          <div className="empty-profile">
            <FileText size={34} />
            <h3>
              {tab === "analysis"
                ? "لا توجد تحليلات لهذا الدور بعد"
                : tab === "results"
                  ? "لا توجد نتائج سابقة"
                  : "لا توجد ملفات منشأة"}
            </h3>
            <p>
              ستظهر الأعمال هنا عند ربط وظيفة فعلية بمصدر بيانات مناسب والتحقق
              من مخرجاتها.
            </p>
          </div>
        )}
      </div>
      <footer className="profile-footer">
        <span>
          <Check size={14} /> دور محدد · تنفيذ معطّل
        </span>
        <button className="primary-button" onClick={onChat}>
          <MessageSquare size={17} /> تحدث مع {employee.name.split(" ")[0]}
        </button>
      </footer>
    </ModalFrame>
  );
}
