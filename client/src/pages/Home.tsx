import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  Activity,
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpLeft,
  Bell,
  BookOpen,
  Boxes,
  Check,
  CheckCircle2,
  ChevronLeft,
  CircleHelp,
  CirclePause,
  Clock3,
  Copy,
  FileBarChart2,
  FileClock,
  FolderOpen,
  GraduationCap,
  Globe2,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Radio,
  Search,
  Settings2,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  Sun,
  Target,
  Unplug,
  Users,
  WifiOff,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { useTheme } from "@/contexts/ThemeContext";
import {
  employees as defaultEmployees,
  departments as defaultDepartments,
} from "@shared/company";
import { siteKnowledge } from "@shared/siteKnowledge";
import OfficeScene from "@/components/OfficeScene";
import EmployeeProfile, { type Employee } from "@/components/EmployeeProfile";
import OwnerActivation from "@/components/OwnerActivation";
import ModalFrame from "@/components/ModalFrame";
import TechnicalAnalysisSection from "@/components/TechnicalAnalysisSection";

const CompanyChat = lazy(() => import("@/components/CompanyChat"));
const LearningCenter = lazy(() => import("@/components/LearningCenter"));
const navigation = [
  { path: "/", title: "لوحة التحكم", icon: LayoutDashboard, group: 0 },
  {
    path: "/office",
    title: "المكتب الافتراضي",
    icon: Boxes,
    group: 0,
    badge: "3D",
  },
  { path: "/team", title: "فريق الذكاء الاصطناعي", icon: Users, group: 0 },
  { path: "/markets", title: "مراقبة الأسواق", icon: Activity, group: 1 },
  { path: "/opportunities", title: "فرص التداول", icon: Target, group: 1 },
  { path: "/risk", title: "إدارة المخاطر", icon: ShieldCheck, group: 1 },
  { path: "/meeting", title: "غرفة الاجتماعات", icon: MessageSquare, group: 1 },
  {
    path: "/reports",
    title: "التقارير والإحصائيات",
    icon: FileBarChart2,
    group: 2,
  },
  { path: "/knowledge", title: "مكتبة المعرفة", icon: BookOpen, group: 2 },
  { path: "/learning", title: "المطوّر والتعلم", icon: GraduationCap, group: 2 },
  { path: "/history", title: "سجل الإجراءات", icon: FileClock, group: 2 },
  { path: "/settings", title: "الإعدادات والربط", icon: Settings2, group: 3 },
];
const symbols = [
  { symbol: "XAUUSD", name: "الذهب / الدولار", className: "gold" },
  { symbol: "EURUSD", name: "اليورو / الدولار", className: "blue" },
  { symbol: "GBPUSD", name: "الجنيه / الدولار", className: "purple" },
  { symbol: "USDJPY", name: "الدولار / الين", className: "green" },
  { symbol: "AUDUSD", name: "الأسترالي / الدولار", className: "blue" },
  { symbol: "USDCAD", name: "الدولار / الكندي", className: "purple" },
  { symbol: "USDCHF", name: "الدولار / الفرنك", className: "green" },
];
const knowledgeIcons = {
  shield: ShieldCheck,
  radio: Radio,
  users: Users,
  boxes: Boxes,
  lock: LockKeyhole,
};
const knowledge = siteKnowledge.map(doc => ({
  ...doc,
  icon: knowledgeIcons[doc.icon],
}));

function Pill({
  children,
  kind = "",
}: {
  children: React.ReactNode;
  kind?: string;
}) {
  return <span className={`pill ${kind}`}>{children}</span>;
}
function Brand() {
  return (
    <div className="brand">
      <img src="/brand.svg" alt="شعار شركة التداول الذكية" />
      <div>
        <strong>
          AI Trading<span>Company</span>
        </strong>
        <small>شركة التداول الذكية</small>
      </div>
    </div>
  );
}
function SectionTitle({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="section-heading">
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {children}
    </div>
  );
}

export default function Home() {
  const [path, navigate] = useLocation();
  const { user, loading, error: authError, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileNav, setMobileNav] = useState(false);
  const [query, setQuery] = useState("");
  const [teamQuery, setTeamQuery] = useState("");
  const [chatOpen, setChatOpen] = useState(false);
  const [chatEmployee, setChatEmployee] = useState<Employee | undefined>();
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(
    null
  );
  const [selectedDepartment, setSelectedDepartment] = useState<string | null>(
    null
  );
  const [notifications, setNotifications] = useState(false);
  const [activation, setActivation] = useState(false);
  const [stopConfirm, setStopConfirm] = useState(false);
  const [knowledgeOpen, setKnowledgeOpen] = useState<string | null>(null);
  const [historyQuery, setHistoryQuery] = useState("");
  const utils = trpc.useUtils();
  const access = trpc.company.access.useQuery(undefined, {
    enabled: !!user,
    retry: false,
  });
  const allowed =
    !!user &&
    !loading &&
    access.data?.userId === user.id &&
    !!access.data?.isOwner;
  const marketFeed = trpc.company.marketFeed.useQuery(undefined, {
    enabled: allowed && (path === "/" || path === "/markets" || chatOpen),
    refetchInterval: 5_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
  const quotesBySymbol = new Map<string, { symbol: string; brokerSymbol: string; bid: number; ask: number; receivedAt: number; stale: boolean }>((marketFeed.data?.quotes ?? []).map(q => [q.symbol, q]));
  const lastReceivedAt = allowed ? marketFeed.data?.receivedAt : null;
  const feedConnected = !!allowed && !!marketFeed.data?.connected;
  const getFreshQuote = (symbol: (typeof symbols)[number]["symbol"]) => {
    if (!allowed) return undefined;
    const quote = quotesBySymbol.get(symbol);
    return quote && !quote.stale && feedConnected ? quote : undefined;
  };
  const formatPrice = (value: number) => new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 5 }).format(value);
  const formatReceivedAt = (receivedAt: number | null | undefined) => receivedAt ? new Date(receivedAt).toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "غير متوفر";
  const bootstrap = trpc.company.bootstrap.useQuery(undefined, {
    enabled: allowed,
    retry: false,
  });
  const audit = trpc.company.audit.useQuery(undefined, {
    enabled: allowed && (path === "/history" || path === "/"),
    retry: false,
  });
  const stop = trpc.company.stop.useMutation({
    onSuccess: async () => {
      setStopConfirm(false);
      await utils.company.bootstrap.invalidate();
      await utils.company.audit.invalidate();
      toast.success(
        "تم تسجيل الإيقاف. بوابة التنفيذ معطّلة؛ لم تُغلق أي صفقة."
      );
    },
    onError: e => toast.error(e.message),
  });
  const opened = trpc.company.profileOpened.useMutation();
  const employees = (
    allowed ? bootstrap.data?.employees || defaultEmployees : defaultEmployees
  ) as Employee[];
  const departments = allowed
    ? bootstrap.data?.departments || defaultDepartments
    : defaultDepartments;
  const title = navigation.find(n => n.path === path)?.title || "لوحة التحكم";
  useEffect(() => {
    document.title = `${title} | AI Trading Company`;
    setMobileNav(false);
    setNotifications(false);
  }, [path, title]);
  useEffect(() => {
    setChatOpen(false);
    setChatEmployee(undefined);
    setSelectedEmployee(null);
    setStopConfirm(false);
  }, [user?.id]);
  useEffect(() => {
    if (user && access.data?.setupRequired) setActivation(true);
  }, [user, access.data?.setupRequired]);
  function requireOwner() {
    if (!user) {
      startLogin();
      return;
    }
    if (!allowed) {
      if (access.data?.setupRequired) setActivation(true);
      else toast.error("هذه المنصة مخصصة لحساب المالك فقط.");
    }
  }
  function openEmployee(employee: Employee) {
    setSelectedEmployee(employee);
    if (allowed) opened.mutate({ employeeId: employee.id });
  }
  function openDepartment(id: string) {
    const employee = employees.find(e => e.departmentId === id);
    if (employee) openEmployee(employee);
    else setSelectedDepartment(id);
  }
  function openChat(employee?: Employee) {
    setChatEmployee(employee);
    setChatOpen(true);
  }
  function downloadText(
    name: string,
    content: string,
    type = "text/plain;charset=utf-8"
  ) {
    const url = URL.createObjectURL(new Blob(["\uFEFF" + content], { type }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }
  const searchResults = query.trim()
    ? employees.filter(e =>
        `${e.name} ${e.role} ${e.specialty}`.includes(query.trim())
      )
    : [];
  const visibleEmployees = employees.filter(e =>
    `${e.name} ${e.role} ${e.specialty}`.includes(teamQuery)
  );
  const dept = departments.find(d => d.id === selectedDepartment);
  const noPrivateAccess = !allowed && !loading;

  return (
    <div className="app-layout" dir="rtl">
      {mobileNav && (
        <div className="nav-scrim" onClick={() => setMobileNav(false)} />
      )}
      <aside className={`sidebar ${mobileNav ? "mobile-open" : ""}`}>
        <Brand />
        <div className="workspace-name">
          <span className="workspace-avatar">AT</span>
          <div>
            <strong>مساحة عملي الخاصة</strong>
            <small>
              <LockKeyhole size={10} /> وصول المالك فقط
            </small>
          </div>
          <ChevronLeft size={15} />
        </div>
        <nav aria-label="التنقل الرئيسي">
          {[0, 1, 2, 3].map(group => (
            <div className="nav-group" key={group}>
              {group < 3 && (
                <span className="nav-label">
                  {
                    ["مقر الشركة", "التحليل والتداول", "المعرفة والمتابعة"][
                      group
                    ]
                  }
                </span>
              )}
              {navigation
                .filter(n => n.group === group)
                .map(n => (
                  <Link
                    href={n.path}
                    className={`nav-item ${path === n.path ? "active" : ""}`}
                    key={n.path}
                  >
                    <n.icon size={18} strokeWidth={1.7} />
                    <span>{n.title}</span>
                    {n.badge && <span className="nav-badge">{n.badge}</span>}
                    {path === n.path && <span className="nav-active-dot" />}
                  </Link>
                ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-assistant">
          <span className="assistant-small-icon">
            <Sparkles size={20} />
          </span>
          <strong>مساعدك الذكي، هنا دائماً</strong>
          <p>اسأل عن شركتك وقواعد تشغيلها.</p>
          <button onClick={() => openChat()}>
            تحدث مع المساعد <ArrowLeft size={15} />
          </button>
        </div>
        <div className="sidebar-bottom">
          <span className="phase-number">01</span>
          <div>
            <strong>الهيكل الأساسي</strong>
            <small>المرحلة الأولى من التطوير</small>
          </div>
          <CircleHelp size={17} />
        </div>
      </aside>
      <div className="main-layout">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-button menu-toggle"
              onClick={() => setMobileNav(true)}
              aria-label="فتح القائمة"
            >
              <Menu size={22} />
            </button>
            <span>مساحة العمل</span>
            <ChevronLeft size={13} />
            <strong>{title}</strong>
          </div>
          <div className="topbar-actions">
            <div className="global-search">
              <Search size={16} />
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="ابحث في فريق الشركة…"
                aria-label="البحث في الموظفين"
              />
              <span className="search-shortcut">بحث</span>
              {query && (
                <div className="search-results">
                  {searchResults.length ? (
                    searchResults.map(e => (
                      <button
                        key={e.id}
                        onClick={() => {
                          openEmployee(e);
                          setQuery("");
                        }}
                      >
                        <span
                          className="avatar tiny"
                          style={{ background: e.color }}
                        >
                          {e.initials}
                        </span>
                        <div>
                          <strong>{e.name}</strong>
                          <small>{e.role}</small>
                        </div>
                        <ChevronLeft size={14} />
                      </button>
                    ))
                  ) : (
                    <p>لا توجد نتائج مطابقة.</p>
                  )}
                </div>
              )}
            </div>
            <button
              className="icon-button"
              onClick={toggleTheme}
              aria-label={
                theme === "dark" ? "تفعيل الوضع الفاتح" : "تفعيل الوضع الداكن"
              }
            >
              {theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
            </button>
            <div className="notification-wrap">
              <button
                className={`icon-button notification-button ${notifications ? "selected" : ""}`}
                onClick={() => setNotifications(!notifications)}
                aria-label="عرض التنبيهات"
              >
                <Bell size={19} />
                <i />
              </button>
              {notifications && (
                <div className="notification-popover">
                  <h3>تنبيهات المنصة</h3>
                  <div>
                    <WifiOff size={19} />
                    <p>
                      <strong>{feedConnected ? "MT4 التجريبي متصل" : lastReceivedAt ? "تغذية MT4 قديمة" : "MT4 غير متصل"}</strong>
                      <small>{feedConnected ? "تحليل يدوي مشروط عند اكتمال الشموع؛ لا تنفيذ." : "لا توجد أسعار حديثة؛ لا تعرض الأسعار القديمة كأنها حالية."}</small>
                    </p>
                  </div>
                  <div>
                    <ShieldCheck size={19} />
                    <p>
                      <strong>التنفيذ معطّل</strong>
                      <small>
                        لا يمكن إرسال أوامر تداول في المرحلة الأولى.
                      </small>
                    </p>
                  </div>
                </div>
              )}
            </div>
            <span className="topbar-divider" />
            {user ? (
              <button
                className="user-button"
                onClick={() => {
                  logout().catch(() => toast.error("تعذر تسجيل الخروج"));
                }}
                title="تسجيل الخروج"
              >
                <span className="user-avatar">
                  {user.name?.charAt(0) || "م"}
                </span>
                <LogOut size={15} />
              </button>
            ) : (
              <button
                className="login-button"
                onClick={() => startLogin()}
                disabled={loading}
              >
                <LockKeyhole size={14} />
                {loading ? "جارٍ التحقق" : "تسجيل الدخول"}
              </button>
            )}
          </div>
        </header>
        <main className="page-content">
          <div className="page-title-row">
            <div>
              <div className="section-eyebrow">مركز قيادة شركتك الذكية</div>
              <h1>{path === "/" ? "نظرة شاملة، وقرار بيدك." : title}</h1>
              <p>
                {path === "/"
                  ? "كل ما تحتاجه لإدارة فريقك، ومتابعة أسواقك، في مكان واحد."
                  : "بيئة واضحة ومنظمة، مبنية على بيانات موثوقة وضوابط ثابتة."}
              </p>
            </div>
            <div className="page-date">
              <Clock3 size={15} />
              <span>
                {new Intl.DateTimeFormat("ar", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                }).format(new Date())}
              </span>
              <Pill kind="neutral">المرحلة الثالثة</Pill>
            </div>
          </div>
          {authError && (
            <div className="inline-error">
              تعذر التحقق من الجلسة. يمكنك إعادة تسجيل الدخول.
            </div>
          )}
          {access.error && (
            <div className="inline-error">
              تعذر التحقق من الصلاحيات.{" "}
              <button onClick={() => access.refetch()}>إعادة المحاولة</button>
            </div>
          )}
          {bootstrap.error && (
            <div className="inline-error">
              تعذر تحميل بيانات الشركة.{" "}
              <button onClick={() => bootstrap.refetch()}>
                إعادة المحاولة
              </button>
            </div>
          )}
          {noPrivateAccess && (
            <div className="access-banner">
              <LockKeyhole size={14} />
              <span>
                {user
                  ? "عرض الهيكل العام. الوصول للبيانات والمحادثات الخاصة يتطلب تفعيل حساب المالك."
                  : "أنت تستعرض هيكل المنصة. سجّل الدخول للوصول إلى بياناتك ومحادثاتك الخاصة."}
              </span>
              <button onClick={requireOwner}>
                {user ? "تفعيل حساب المالك" : "تسجيل الدخول"}
                <ArrowLeft size={13} />
              </button>
            </div>
          )}
          {path === "/" && (
            <>
              <section className="welcome-card">
                <div className="welcome-copy">
                  <Pill>
                    <span className="white-dot" /> شركتك الذكية، تحت إشرافك
                  </Pill>
                  <h2>
                    فريق متخصص.
                    <br />
                    والقرار دائماً لك.
                  </h2>
                  <p>
                    تعرّف على فريقك ومقر شركتك الافتراضي.
                    <br />
                    التحليل أولاً، والشفافية في كل خطوة.
                  </p>
                  <button
                    className="hero-button"
                    onClick={() => navigate("/office")}
                  >
                    استكشف مقر الشركة <ArrowUpLeft size={17} />
                  </button>
                </div>
                <div className="welcome-art" aria-hidden="true">
                  <div className="art-orbit orbit-one" />
                  <div className="art-orbit orbit-two" />
                  <div className="art-orbit orbit-three" />
                  <img src="/brand.svg" alt="" />
                  <span className="art-caption">
                    INTELLIGENCE. WITH OVERSIGHT.
                  </span>
                  <span className="art-chip">
                    <ShieldCheck size={14} /> Analysis Only
                  </span>
                </div>
                <div className="hero-bottom">
                  <span>
                    <ShieldCheck size={12} /> تنفيذ معطّل افتراضياً
                  </span>
                  <span>
                    MetaTrader 4 <span className="hero-dot" /> Approval Required
                  </span>
                </div>
              </section>
              <div className="metric-row">
                <Metric
                  icon={Unplug}
                  label="الاتصال بالسوق"
                  value={feedConnected ? "متصل" : lastReceivedAt ? "بيانات قديمة" : "غير متصل"}
                  detail={feedConnected ? `آخر استلام ${formatReceivedAt(lastReceivedAt)}` : "بانتظار دفعة أسعار MT4 تجريبية"}
                  color={feedConnected ? "green" : "orange"}
                />
                <Metric
                  icon={Users}
                  label="فريق الذكاء الاصطناعي"
                  value={String(employees.length).padStart(2, "0")}
                  detail="موظفون افتراضيون محددو الأدوار"
                  color="wine"
                />
                <Metric
                  icon={Target}
                  label="فرص التداول"
                  value="—"
                  detail="لا توصيات دون بيانات موثوقة"
                  color="blue"
                />
                <Metric
                  icon={ShieldCheck}
                  label="حالة التنفيذ"
                  value="معطّل"
                  detail="التحليل فقط · القرار للمستخدم"
                  color="green"
                />
              </div>
              <div className="dashboard-middle">
                <section className="panel office-panel">
                  <SectionTitle
                    title="مقر شركتك الافتراضي"
                    description="اختر قسماً وتعرّف على الموظف المسؤول عنه."
                  >
                    <Link href="/office" className="text-link">
                      عرض موسّع <ArrowUpLeft size={15} />
                    </Link>
                  </SectionTitle>
                  <OfficeScene
                    onSelect={openDepartment}
                    dark={theme === "dark"}
                  />
                  <div className="office-card-footer">
                    <span>
                      <span className="neutral-dot" /> {departments.length}{" "}
                      قسماً · {employees.length} موظفين
                    </span>
                    <span>
                      <CirclePause size={13} /> بانتظار بيانات السوق
                    </span>
                  </div>
                </section>
                <section className="panel safety-panel">
                  <SectionTitle title="سلامة التشغيل" />
                  <div className="safe-illustration">
                    <span>
                      <ShieldCheck size={32} />
                    </span>
                    <Pill kind="green">بيئة تحليل آمنة</Pill>
                  </div>
                  <p className="safety-description">
                    الذكاء الاصطناعي يحلل ويشرح.
                    <br />
                    أنت وحدك تتخذ قرار التداول.
                  </p>
                  <div className="safety-list">
                    <SafetyRow label="وضع التشغيل" value="Analysis Only" />
                    <SafetyRow label="منصة التداول" value="MetaTrader 4" />
                    <SafetyRow
                      label="طريقة الموافقة"
                      value="Approval Required"
                    />
                    <SafetyRow label="بوابة التنفيذ" value="غير مفعّلة" />
                  </div>
                  <button
                    className="stop-button"
                    onClick={() =>
                      allowed ? setStopConfirm(true) : requireOwner()
                    }
                  >
                    <ShieldOff size={16} />
                    {bootstrap.data?.stopped
                      ? "تم تسجيل الإيقاف"
                      : "إيقاف طارئ"}
                    <span>STOP ALL</span>
                  </button>
                  <small>لا يغلق الصفقات المفتوحة تلقائياً.</small>
                </section>
              </div>
              <div className="dashboard-bottom">
                <section className="panel team-preview">
                  <SectionTitle
                    title="تعرّف على فريقك"
                    description="تخصصات مختلفة، ورؤية واحدة."
                  >
                    <Link href="/team" className="text-link">
                      كل الفريق <ArrowLeft size={14} />
                    </Link>
                  </SectionTitle>
                  <div className="preview-people">
                    {employees.slice(0, 5).map(e => (
                      <button key={e.id} onClick={() => openEmployee(e)}>
                        <span
                          className="avatar"
                          style={{ background: e.color }}
                        >
                          {e.initials}
                          <i />
                        </span>
                        <strong>{e.name.split(" ")[0]}</strong>
                        <small>
                          {e.role.replace("محلل ", "").replace("مدير ", "")}
                        </small>
                      </button>
                    ))}
                  </div>
                </section>
                <section className="panel market-preview">
                  <SectionTitle title="الأسواق المختارة">
                    <Link href="/markets" className="text-link">
                      عرض الأسواق <ArrowLeft size={14} />
                    </Link>
                  </SectionTitle>
                  {symbols.slice(0, 3).map(s => (
                    (() => {
                      const quote = getFreshQuote(s.symbol);
                      return (
                    <div className="market-mini" key={s.symbol}>
                      <span className={`symbol-mark ${s.className}`}>
                        {s.symbol === "XAUUSD" ? "Au" : s.symbol.slice(0, 2)}
                      </span>
                      <div>
                        <strong className="latin">{s.symbol}</strong>
                        <small>{s.name}</small>
                      </div>
                      <span className="market-price">{quote ? formatPrice(quote.bid) : "—"}</span>
                      <span className="waiting-label">{quote ? "Bid · MT4" : lastReceivedAt ? "تغذية قديمة" : "بانتظار الربط"}</span>
                    </div>
                      );
                    })()
                  ))}
                </section>
              </div>
              <div className="connection-note">
                <WifiOff size={16} />
                <p>
                  <strong>{feedConnected ? "الأسعار من MT4 التجريبي." : "بيانات السوق غير متاحة حالياً."}</strong> {feedConnected ? "عرض قراءة فقط؛ لا تنفذ المنصة صفقات." : "لا تُعرض أسعار قديمة أو توصيات عند غياب التغذية."}
                </p>
                <Link href="/settings">
                  تفاصيل الربط <ArrowLeft size={13} />
                </Link>
              </div>
            </>
          )}
          {path === "/office" && (
            <>
              <section className="panel full-office">
                <SectionTitle
                  title="مكتب واحد. خبرات متكاملة."
                  description="تجوّل في المقر ثلاثي الأبعاد أو اختر القسم مباشرة من القائمة."
                />
                <OfficeScene
                  expanded
                  onSelect={openDepartment}
                  dark={theme === "dark"}
                />
              </section>
              <section className="departments-section">
                <SectionTitle
                  title="أقسام الشركة"
                  description="كل مساحة لها دور واضح في منظومة العمل."
                />
                <div className="departments-grid">
                  {departments.map((d, i) => (
                    <button
                      className="department-card"
                      key={d.id}
                      onClick={() => openDepartment(d.id)}
                    >
                      <span className="department-number">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <div>
                        <h3>{d.name}</h3>
                        <p>{d.description}</p>
                      </div>
                      <ArrowUpLeft size={19} />
                    </button>
                  ))}
                </div>
              </section>
            </>
          )}
          {path === "/team" && (
            <>
              <div className="team-toolbar">
                <span className="quiet-text">
                  {employees.length} موظفين افتراضيين · لا مهام سوقية منفّذة بعد
                </span>
                <div className="field-search">
                  <Search size={17} />
                  <input
                    value={teamQuery}
                    onChange={e => setTeamQuery(e.target.value)}
                    placeholder="ابحث بالاسم أو التخصص…"
                    aria-label="البحث في الفريق"
                  />
                </div>
              </div>
              <div className="team-grid">
                {visibleEmployees.map(e => (
                  <button
                    className="team-member-card"
                    onClick={() => openEmployee(e)}
                    key={e.id}
                  >
                    <div className="member-top">
                      <span
                        className="avatar large"
                        style={{ background: e.color }}
                      >
                        {e.initials}
                      </span>
                      <ArrowUpLeft size={18} />
                    </div>
                    <h3>{e.name}</h3>
                    <p className="member-role">{e.role}</p>
                    <p>{e.specialty}</p>
                    <div className="member-bottom">
                      <span className="neutral-dot" /> بانتظار البيانات{" "}
                      <span>
                        عرض الملف <ChevronLeft size={13} />
                      </span>
                    </div>
                  </button>
                ))}
              </div>
              {!visibleEmployees.length && (
                <div className="panel empty-state">
                  <Search size={34} />
                  <h3>لا يوجد موظف مطابق لبحثك</h3>
                  <button
                    className="secondary-button"
                    onClick={() => setTeamQuery("")}
                  >
                    مسح البحث
                  </button>
                </div>
              )}
            </>
          )}
          {path === "/markets" && (
            <>
              <div className="connection-note">
                <WifiOff size={18} />
                <p>
                  <strong>{feedConnected ? "تغذية MT4 التجريبية متصلة." : lastReceivedAt ? "تغذية MT4 قديمة." : "MT4 غير متصل."}</strong> {feedConnected ? "المصدر حساب تجريبي عبر EA قراءة فقط؛ الأسعار للعرض وليست أسعار تنفيذ." : "لن تُعامل الأسعار القديمة كأنها حديثة."}
                </p>
                <Link href="/settings">
                  إعداد الاتصال <ArrowLeft size={14} />
                </Link>
              </div>
              <section className="panel">
                <SectionTitle
                  title="قائمة الأسواق"
                  description={`مصدر الأسعار: MT4 تجريبي · آخر استلام: ${formatReceivedAt(lastReceivedAt)} · التحديث كل 5 ثوانٍ`}
                />
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>الرمز</th>
                        <th>السوق</th>
                        <th>Bid / Ask</th>
                        <th>السبريد</th>
                        <th>آخر تحديث</th>
                        <th>الحالة</th>
                      </tr>
                    </thead>
                    <tbody>
                      {symbols.map(s => (
                        <tr key={s.symbol}>
                          <td>
                            <strong className="latin">{s.symbol}</strong>
                          </td>
                          <td>{s.name}</td>
                          <td>{getFreshQuote(s.symbol) ? `${formatPrice(getFreshQuote(s.symbol)!.bid)} / ${formatPrice(getFreshQuote(s.symbol)!.ask)}` : "— / —"}</td>
                          <td>{getFreshQuote(s.symbol) ? formatPrice(getFreshQuote(s.symbol)!.ask - getFreshQuote(s.symbol)!.bid) : "—"}</td>
                          <td>{formatReceivedAt(getFreshQuote(s.symbol)?.receivedAt ?? lastReceivedAt)}</td>
                          <td>
                            <Pill kind={getFreshQuote(s.symbol) ? "green" : "neutral"}>{getFreshQuote(s.symbol) ? "متصل · Demo" : lastReceivedAt ? "قديمة · مخفية" : allowed ? "بانتظار الجسر" : "تسجيل دخول المالك"}</Pill>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
              <AccountStatus />
            </>
          )}
          {path === "/opportunities" && (
            <TechnicalAnalysisSection allowed={allowed} onHelp={() => openChat()} />
          )}
          {path === "/risk" && (
            <>
              <FuturePanel
                icon={ShieldCheck}
                title="حساب دقيق، لا افتراضات"
                description="حاسبة المخاطر وحجم العقد ستُبنى في المرحلة الخامسة بعد توفر خصائص الرمز وقيمة النقطة وبيانات الوسيط الفعلية. لا يُعرض حجم عقد على أنه دقيق عند نقص هذه البيانات."
                phase="المرحلة الخامسة · إدارة المخاطر"
                onHelp={() => openChat()}
              />
              <div className="protection-rules">
                {[
                  "لا Martingale أو مضاعفة لتعويض الخسائر",
                  "لا تغيير تلقائي لحدود المخاطرة",
                  "لا توصية دون وقف خسارة قابل للتحقق",
                ].map(x => (
                  <div key={x}>
                    <ShieldCheck size={20} />
                    <span>{x}</span>
                  </div>
                ))}
              </div>
            </>
          )}
          {path === "/meeting" && (
            <>
              <section className="panel meeting-panel">
                <SectionTitle
                  title="طاولة المراجعة المشتركة"
                  description="المقر جاهز. لن يبدأ الاجتماع التحليلي قبل تفعيل منظومة الوكلاء وبيانات السوق."
                />
                <div className="meeting-status">
                  <CirclePause size={21} />
                  <strong>لم يبدأ أي اجتماع تحليلي</strong>
                  <Pill kind="neutral">المرحلة الرابعة</Pill>
                </div>
                <div className="meeting-members">
                  {employees
                    .filter(e =>
                      [
                        "ceo",
                        "gold",
                        "technical",
                        "news",
                        "risk",
                        "audit",
                      ].includes(e.id)
                    )
                    .map(e => (
                      <button key={e.id} onClick={() => openEmployee(e)}>
                        <span
                          className="avatar"
                          style={{ background: e.color }}
                        >
                          {e.initials}
                        </span>
                        <div>
                          <strong>{e.name}</strong>
                          <small>{e.role}</small>
                        </div>
                        <span>لا رأي صادر بعد</span>
                      </button>
                    ))}
                </div>
                <div className="profile-note">
                  <ShieldCheck size={19} />
                  <span>
                    ستظهر الآراء والأدلة ونقاط الاتفاق والاختلاف والمعلومات
                    الناقصة والقرار النهائي عند تنفيذ اجتماع فعلي.
                  </span>
                </div>
              </section>
            </>
          )}
          {path === "/reports" && (
            <FuturePanel
              icon={FileBarChart2}
              title="الأرقام تحكي الحقيقة، حين تتوفر"
              description="لا توجد نتائج تحليلات أو صفقات حقيقية أو اختبارات تاريخية بعد. ستظل هذه النتائج منفصلة، مع حجم العينة والفترة والتكاليف والافتراضات، دون اختلاق نسب نجاح."
              phase="المرحلة السادسة · التقارير"
              onHelp={() => openChat()}
            />
          )}
          {path === "/knowledge" && (
            <>
              <div className="knowledge-intro">
                <div>
                  <span className="section-eyebrow">مصدر معرفة المساعد</span>
                  <h2>
                    قواعد واضحة.
                    <br />
                    إجابات قابلة للمراجعة.
                  </h2>
                  <p>
                    محتوى تأسيسي من مواصفات شركتك. المساعد يستند إلى هذه القواعد
                    وملفات الفريق، ولا يعدّلها تلقائياً.
                  </p>
                </div>
                <BookOpen size={76} strokeWidth={1} />
              </div>
              <div className="knowledge-grid">
                {knowledge.map(k => (
                  <article className="panel knowledge-card" key={k.id}>
                    <span className="knowledge-icon">
                      <k.icon size={23} />
                    </span>
                    <small>{k.subtitle}</small>
                    <h3>{k.title}</h3>
                    <p>
                      {knowledgeOpen === k.id
                        ? k.content
                        : k.content.slice(0, 120) + "…"}
                    </p>
                    <div>
                      <button
                        className="text-link"
                        onClick={() =>
                          setKnowledgeOpen(knowledgeOpen === k.id ? null : k.id)
                        }
                      >
                        {knowledgeOpen === k.id
                          ? "اختصار المحتوى"
                          : "قراءة الدليل"}
                        <ChevronLeft size={14} />
                      </button>
                      <button
                        className="icon-button"
                        onClick={() =>
                          downloadText(
                            `${k.title}.txt`,
                            k.title + "\n\n" + k.content
                          )
                        }
                        aria-label={`تنزيل ${k.title}`}
                      >
                        <ArrowDownToLine size={17} />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
              <div className="connection-note">
                <FolderOpen size={18} />
                <p>
                  رفع ملفات PDF وWord وExcel والبحث داخلها يندرج ضمن المرحلة
                  السادسة؛ لا توجد ملفات مرفوعة في هذا الإصدار.
                </p>
              </div>
            </>
          )}
          {path === "/learning" && <LearningCenter allowed={allowed} employees={employees} />}
          {path === "/history" && (
            <section className="panel">
              <SectionTitle
                title="سجل الإجراءات"
                description="أحداث فعلية مسجلة من استخدام المنصة؛ ليس سجل تداول أو أرباح."
              >
                <button
                  className="secondary-button compact"
                  disabled={!allowed || !audit.data?.length}
                  onClick={() => {
                    const rows = audit.data || [];
                    downloadText(
                      "سجل-الإجراءات.csv",
                      "الوقت,الإجراء,التفاصيل\n" +
                        rows
                          .map(a =>
                            [
                              new Date(a.createdAt).toISOString(),
                              a.action,
                              a.details,
                            ]
                              .map(
                                x =>
                                  `"${String(x || "").replaceAll('"', '""')}"`
                              )
                              .join(",")
                          )
                          .join("\n"),
                      "text/csv;charset=utf-8"
                    );
                  }}
                >
                  <ArrowDownToLine size={15} /> تصدير السجل
                </button>
              </SectionTitle>
              <div className="field-search history-search">
                <Search size={17} />
                <input
                  placeholder="ابحث في الإجراءات…"
                  aria-label="البحث في سجل الإجراءات"
                  value={historyQuery}
                  onChange={e => setHistoryQuery(e.target.value)}
                />
              </div>
              {!allowed ? (
                <PrivateEmpty onLogin={requireOwner} />
              ) : audit.isLoading ? (
                <div className="empty-state">
                  <p>جارٍ تحميل السجل…</p>
                </div>
              ) : audit.error ? (
                <div className="inline-error">
                  تعذر تحميل السجل.
                  <button onClick={() => audit.refetch()}>
                    إعادة المحاولة
                  </button>
                </div>
              ) : !audit.data?.length ? (
                <div className="empty-state">
                  <FileClock size={36} />
                  <h3>لا توجد إجراءات مسجلة بعد</h3>
                  <p>
                    ستظهر هنا عمليات فتح الملفات والمحادثات والإيقاف الفعلية.
                  </p>
                </div>
              ) : (
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>الوقت</th>
                        <th>الإجراء</th>
                        <th>التفاصيل</th>
                      </tr>
                    </thead>
                    <tbody>
                      {audit.data
                        .filter(a =>
                          `${a.action} ${a.details}`.includes(historyQuery)
                        )
                        .map(a => (
                          <tr key={a.id}>
                            <td>
                              {new Date(a.createdAt).toLocaleString("ar")}
                            </td>
                            <td>
                              <Pill kind="neutral">{a.action}</Pill>
                            </td>
                            <td>{a.details}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                  {audit.data.filter(a =>
                    `${a.action} ${a.details}`.includes(historyQuery)
                  ).length === 0 && (
                    <p className="empty-state">لا توجد نتائج مطابقة.</p>
                  )}
                </div>
              )}
            </section>
          )}
          {path === "/settings" && (
            <>
              <section className="panel settings-panel">
                <SectionTitle
                  title="ضوابط التشغيل الأساسية"
                  description="ثابتة في هذا الإصدار. لا يستطيع المساعد تغييرها."
                />
                <div className="settings-rows">
                  <SettingRow
                    title="نمط العمل"
                    description="تحليل ومراجعة فقط، دون إرسال أوامر"
                    value="Analysis Only"
                  />
                  <SettingRow
                    title="منصة التداول"
                    description="جسر قراءة فقط لحساب تجريبي؛ لا يحتفظ بكلمة مرور الوسيط"
                    value="MetaTrader 4"
                  />
                  <SettingRow
                    title="الموافقة على الصفقات"
                    description="كل أمر مستقبلي يتطلب موافقة منفصلة وصريحة"
                    value="Approval Required"
                  />
                  <SettingRow
                    title="بوابة التنفيذ"
                    description="غير موجودة في المرحلة الأولى"
                    value="معطّلة"
                  />
                </div>
              </section>
              <AccountStatus />
              <section className="panel settings-panel">
                <SectionTitle
                  title="حماية حساب المالك"
                  description="تسجيل دخول موثق، ثم تفعيل أحادي الاستخدام."
                />
                <div className="owner-setting">
                  <span className="knowledge-icon">
                    <LockKeyhole size={23} />
                  </span>
                  <div>
                    <h3>
                      {allowed ? "حساب المالك مفعّل" : "ربط الشركة بحسابك"}
                    </h3>
                    <p>
                      {allowed
                        ? "بياناتك ومحادثاتك محمية على الخادم، ومفصولة حسب المستخدم."
                        : "سجّل الدخول ثم أدخل رمز التفعيل الخاص المرفق مع تسليم المشروع."}
                    </p>
                  </div>
                  <button
                    className="secondary-button"
                    onClick={allowed ? () => logout() : requireOwner}
                  >
                    {allowed ? "تسجيل الخروج" : "تفعيل حساب المالك"}
                  </button>
                </div>
              </section>
              <section className="panel settings-panel">
                <SectionTitle title="الاستعداد لربط MT4" />
                <div className="profile-note">
                  <Unplug size={23} />
                  <span>
                    يوجد الآن Expert Advisor للقراءة فقط. يتطلب MT4 المكتبي على كمبيوتر أو VPS بحساب تجريبي. يرسل Bid/Ask عبر HTTPS كل 5 ثوانٍ؛ تتحول الحالة إلى غير متصل بعد 30 ثانية بلا تحديث. تطبيق iPhone لا يستضيف الجسر.
                  </span>
                </div>
                <p className="quiet-text settings-foot">
                  لم تبدأ الأسعار بالوصول بعد. أضف سر الخادم MT4_BRIDGE_TOKEN، أدخل السر نفسه في خصائص EA، وحدد نطاق HTTPS في قائمة WebRequest داخل MT4. لن نطلب كلمة مرور حساب MT4 أو نخزّنها.
                </p>
                <div className="settings-links">
                  <a className="text-link" href="/AITradingCompany_ReadOnlyBridge.mq4" download>تنزيل Expert Advisor</a>
                  <a className="text-link" href="/mt4-setup-ar.md" target="_blank" rel="noreferrer">قراءة دليل الإعداد التفصيلي</a>
                </div>
              </section>
            </>
          )}
          <footer className="page-footer">
            <span>
              AI Trading Company <i /> وضوح في التحليل. سيطرة على القرار.
            </span>
            <span>
              <LockKeyhole size={11} /> منصة خاصة · Analysis Only
            </span>
          </footer>
        </main>
      </div>
      {!chatOpen && (
        <button className="floating-chat" onClick={() => openChat()}>
          <Sparkles size={20} />
          <span>اسأل المساعد</span>
          <span className="floating-dot" />
        </button>
      )}
      {chatOpen && (
        <Suspense
          fallback={
            <div className="chat-panel">
              <div className="empty-state">
                <Sparkles size={24} />
                <p>جارٍ فتح المساعد…</p>
                <button
                  className="secondary-button"
                  onClick={() => setChatOpen(false)}
                >
                  إغلاق
                </button>
              </div>
            </div>
          }
        >
          <CompanyChat
            key={`${user?.id ?? "public"}:${chatEmployee?.id ?? "company"}`}
            open={chatOpen}
            onClose={() => setChatOpen(false)}
            employee={chatEmployee}
            allowed={allowed}
            marketConnected={feedConnected}
            onLogin={requireOwner}
          />
        </Suspense>
      )}
      {selectedEmployee && (
        <EmployeeProfile
          key={selectedEmployee.id}
          employee={selectedEmployee}
          allowed={allowed}
          onClose={() => setSelectedEmployee(null)}
          onChat={() => {
            openChat(selectedEmployee);
            setSelectedEmployee(null);
          }}
        />
      )}
      {activation && user && (
        <OwnerActivation onClose={() => setActivation(false)} />
      )}
      {dept && (
        <ModalFrame
          className="activation-modal department-modal"
          title={dept.name}
          onClose={() => setSelectedDepartment(null)}
        >
          <button
            className="modal-close icon-button"
            onClick={() => setSelectedDepartment(null)}
            aria-label="إغلاق القسم"
          >
            <X size={20} />
          </button>
          <span className="sparkle-circle">
            <Boxes size={28} />
          </span>
          <h2>{dept.name}</h2>
          <p>{dept.description}</p>
          <div className="profile-note">
            هذا القسم مجهّز ضمن هيكل الشركة. لا توجد أعمال أو تقارير سوقية صادرة
            منه بعد.
          </div>
          <button
            className="primary-button"
            onClick={() => {
              navigate(
                dept.id === "meeting"
                  ? "/meeting"
                  : dept.id === "reports"
                    ? "/reports"
                    : "/knowledge"
              );
              setSelectedDepartment(null);
            }}
          >
            عرض القسم <ArrowLeft size={17} />
          </button>
        </ModalFrame>
      )}
      {stopConfirm && (
        <ModalFrame
          className="activation-modal"
          title="تسجيل الإيقاف الطارئ"
          onClose={() => {
            if (!stop.isPending) setStopConfirm(false);
          }}
        >
          <span className="sparkle-circle danger">
            <ShieldOff size={29} />
          </span>
          <h2 id="stop-title">تسجيل الإيقاف الطارئ؟</h2>
          <p>
            سيُسجّل الإجراء في سجل التدقيق. بوابة التنفيذ غير موجودة ومعطّلة في
            هذه المرحلة. هذا الإجراء لا يغلق أو يعدّل أي صفقة مفتوحة في MT4.
          </p>
          <div className="confirm-actions">
            <button
              className="stop-button"
              onClick={() => stop.mutate()}
              disabled={stop.isPending}
            >
              {stop.isPending ? "جارٍ التسجيل…" : "تأكيد STOP ALL"}
            </button>
            <button
              className="secondary-button"
              autoFocus
              onClick={() => setStopConfirm(false)}
              disabled={stop.isPending}
            >
              إلغاء
            </button>
          </div>
        </ModalFrame>
      )}
    </div>
  );
}
function Metric({
  icon: Icon,
  label,
  value,
  detail,
  color,
}: {
  icon: typeof Users;
  label: string;
  value: string;
  detail: string;
  color: string;
}) {
  return (
    <section className="metric-card">
      <div className="metric-top">
        <span>{label}</span>
        <span className={`metric-icon ${color}`}>
          <Icon size={19} strokeWidth={1.6} />
        </span>
      </div>
      <strong
        className={/^\d/.test(value) ? "metric-value latin" : "metric-value"}
      >
        {value}
      </strong>
      <small>
        <span className={`mini-dot ${color}`} />
        {detail}
      </small>
    </section>
  );
}
function SafetyRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span>{label}</span>
      <strong dir="auto">
        {value}
        <LockKeyhole size={11} />
      </strong>
    </div>
  );
}
function SettingRow({
  title,
  description,
  value,
}: {
  title: string;
  description: string;
  value: string;
}) {
  return (
    <div>
      <span className="setting-lock">
        <LockKeyhole size={18} />
      </span>
      <section>
        <h3>{title}</h3>
        <p>{description}</p>
      </section>
      <Pill kind="neutral">{value}</Pill>
    </div>
  );
}
function FuturePanel({
  icon: Icon,
  title,
  description,
  phase,
  onHelp,
}: {
  icon: typeof Users;
  title: string;
  description: string;
  phase: string;
  onHelp: () => void;
}) {
  return (
    <section className="panel future-panel">
      <span className="future-icon">
        <Icon size={43} strokeWidth={1.3} />
      </span>
      <Pill kind="neutral">
        <LockKeyhole size={12} />
        {phase}
      </Pill>
      <h2>{title}</h2>
      <p>{description}</p>
      <div className="future-no-data">
        <WifiOff size={16} /> لا توجد بيانات سوق متصلة · لا نتائج أو توصيات
        مختلقة
      </div>
      <button className="secondary-button" onClick={onHelp}>
        <Sparkles size={17} /> اسأل عن هذا القسم
      </button>
      <small>يبدأ تطوير المرحلة التالية بعد مراجعتك وموافقتك.</small>
    </section>
  );
}
function PrivateEmpty({ onLogin }: { onLogin: () => void }) {
  return (
    <div className="empty-state">
      <LockKeyhole size={36} />
      <h3>سجلك خاص بك</h3>
      <p>يتطلب عرض الإجراءات تسجيل الدخول بحساب المالك.</p>
      <button className="primary-button" onClick={onLogin}>
        تسجيل الدخول
      </button>
    </div>
  );
}
function AccountStatus() {
  return (
    <section className="panel account-panel">
      <SectionTitle
        title="حالة حساب التداول"
        description="لا توجد بيانات حساب متصلة أو أذونات قراءة MT4 بعد."
      />
      <div className="account-fields">
        {[
          "اسم الوسيط",
          "رقم الحساب",
          "نوع الحساب Demo / Live",
          "الرصيد / حقوق الملكية",
          "الهامش المستخدم / الحر",
          "الصفقات المفتوحة",
          "الربح والخسارة العائمة",
          "آخر تحديث / مصدر البيانات",
        ].map(label => (
          <div key={label}>
            <small>{label}</small>
            <strong>غير متوفر</strong>
          </div>
        ))}
      </div>
    </section>
  );
}
