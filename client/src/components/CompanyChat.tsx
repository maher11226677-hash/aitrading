import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  BookOpen,
  Check,
  Copy,
  LockKeyhole,
  MessageSquarePlus,
  Sparkles,
  X,
} from "lucide-react";
import { Streamdown } from "streamdown";
import { trpc } from "@/lib/trpc";

export default function CompanyChat({
  open,
  onClose,
  employee,
  allowed,
  marketConnected,
  onLogin,
}: {
  open: boolean;
  onClose: () => void;
  employee?: { id: string; name: string; role: string };
  allowed: boolean;
  marketConnected: boolean;
  onLogin: () => void;
}) {
  const [input, setInput] = useState("");
  const [pendingQuestion, setPendingQuestion] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const utils = trpc.useUtils();
  const messages = trpc.company.messages.useQuery(
    { employeeId: employee?.id },
    { enabled: open && allowed, retry: false }
  );
  const visibleMessages = allowed ? messages.data : undefined;
  const legacyNoFeedAnswer = "لا يوجد اتصال ببيانات السوق أو الأخبار أو MetaTrader 4 في المرحلة الأولى. لا أستطيع تقديم أسعار أو أخبار حية أو تحليل أو توصيات أو إشارات أو تنفيذ أو نتائج تداول، حتى لو زُوِّدتُ ببيانات داخل الرسالة. جميع الشخصيات الافتراضية غير نشطة وبانتظار مصدر موثوق؛ يمكنني فقط شرح هيكل الشركة وسياسات الموقع. [سياسة التشغيل](/knowledge) [الفريق](/team)";
  const ask = trpc.company.ask.useMutation({
    onSuccess: async () => {
      await utils.company.messages.invalidate();
      setPendingQuestion("");
      setInput("");
    },
    onError: () => setPendingQuestion(""),
  });
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.data, pendingQuestion, ask.isPending]);
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (open) window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open, onClose]);
  function send(text = input) {
    if (!allowed) {
      onLogin();
      return;
    }
    if (!text.trim() || ask.isPending) return;
    setPendingQuestion(text.trim());
    ask.mutate({ message: text.trim(), employeeId: employee?.id });
  }
  if (!open) return null;
  const suggestions = employee
    ? ["ما مسؤولياتك في الشركة؟", "ما البيانات التي تحتاجها؟"]
        : [
        "كيف تعمل الشركة؟",
        "هل يمكنك تحليل الذهب الآن؟",
        "ما ضوابط تنفيذ الصفقات؟",
      ];
  return (
    <aside
      className="chat-panel"
      aria-label="المساعد الذكي"
      role="dialog"
      aria-modal="false"
    >
      <header className="chat-head">
        <span className="chat-logo">
          <Sparkles size={22} />
        </span>
        <div>
          <h3>{employee ? employee.name : "مساعد الشركة"}</h3>
          <p>{employee?.role || "معرفة المنصة · تحليل يدوي مشروط"}</p>
        </div>
        <button
          className="icon-button"
          onClick={onClose}
          aria-label="إغلاق المحادثة"
        >
          <X size={20} />
        </button>
      </header>
      <div className="chat-source">
        <BookOpen size={14} /> معرفة المنصة <span>•</span> {marketConnected ? "MT4 Demo · تحليل يدوي عند اكتمال الشموع" : "تغذية MT4 غير متصلة حالياً"}
      </div>
      <div className="chat-messages">
        {!visibleMessages?.length && (
          <div className="chat-welcome">
            <span className="sparkle-circle">
              <Sparkles size={28} />
            </span>
            <h3>
              {employee
                ? `مرحباً، أنا ${employee.name.split(" ")[0]}`
                : "كيف أستطيع مساعدتك؟"}
            </h3>
            <p>
              اسألني عن الشركة أو عن تحليل يدوي مشروط. لا أصدر خطة إلا إذا وصلت شموع مكتملة وحديثة على M15 وH1؛ لا أنفذ أوامر تداول.
            </p>
            <div className="chat-suggestions">
              {suggestions.map(s => (
                <button key={s} onClick={() => send(s)}>
                  {s}
                  <ArrowUp size={14} />
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.isLoading && (
          <p className="quiet-text">جارٍ تحميل المحادثة المحفوظة…</p>
        )}
        {messages.error && (
          <div className="inline-error">
            تعذر تحميل المحادثة.{" "}
            <button onClick={() => messages.refetch()}>إعادة المحاولة</button>
          </div>
        )}
        {visibleMessages?.map(m => (
          <div key={m.id} className={`chat-message ${m.role}`}>
            <div className="message-label">
              {m.role === "assistant" ? (
                <>
                  <Sparkles size={12} /> {employee?.name || "مساعد الشركة"}
                </>
              ) : (
                "أنت"
              )}
            </div>
            <div className="message-body">
              <Streamdown>{m.content === legacyNoFeedAnswer
                ? marketConnected
                  ? "تحديث: تغذية MT4 التجريبية متصلة. التحليل اليدوي المشروط متاح فقط عند استلام شموع مكتملة وحديثة على M15 وH1؛ لا أرسل أوامر."
                  : "تحديث: لا توجد حالياً تغذية MT4 حديثة. لن أعرض قيماً قديمة أو أنشئ خطة حتى تعود البيانات الصالحة."
                : m.content}</Streamdown>
            </div>
            {m.role === "assistant" && (
              <button
                className="copy-message"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(m.content);
                    setCopied(m.id);
                    setTimeout(() => setCopied(null), 1800);
                  } catch {
                    setCopied(null);
                  }
                }}
                aria-label="نسخ الإجابة"
              >
                {copied === m.id ? <Check size={13} /> : <Copy size={13} />}
              </button>
            )}
          </div>
        ))}
        {pendingQuestion && (
          <div className="chat-message user">
            <div className="message-label">أنت</div>
            {pendingQuestion}
          </div>
        )}
        {ask.isPending && (
          <div className="thinking">
            <span />
            <span />
            <span /> يراجع محتوى المنصة…
          </div>
        )}
        {ask.error && (
          <div className="inline-error">
            {ask.error.message}
            <button onClick={() => send()}>إعادة المحاولة</button>
          </div>
        )}
        <div ref={bottom} />
      </div>
      {!allowed && (
        <button className="chat-login" onClick={onLogin}>
          <LockKeyhole size={16} /> سجّل الدخول بحساب المالك للمحادثة
        </button>
      )}
      <form
        className="chat-form"
        onSubmit={e => {
          e.preventDefault();
          send();
        }}
      >
        <textarea
          aria-label="سؤالك للمساعد"
          maxLength={1500}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          placeholder="اكتب سؤالك هنا…"
          rows={1}
          disabled={ask.isPending}
        />
        <button
          type="submit"
          disabled={ask.isPending || !input.trim()}
          aria-label="إرسال السؤال"
        >
          <ArrowUp size={20} />
        </button>
      </form>
      <div className="chat-foot">
        <LockKeyhole size={11} /> محادثة خاصة · لا يملك المساعد صلاحية التداول
      </div>
    </aside>
  );
}
