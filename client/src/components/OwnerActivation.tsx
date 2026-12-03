import { useState } from "react";
import { KeyRound, ShieldCheck, X } from "lucide-react";
import { trpc } from "@/lib/trpc";
import ModalFrame from "./ModalFrame";

export default function OwnerActivation({ onClose }: { onClose: () => void }) {
  const [code, setCode] = useState("");
  const utils = trpc.useUtils();
  const claim = trpc.company.claimOwner.useMutation({
    onSuccess: async () => {
      setCode("");
      await utils.company.access.invalidate();
      await utils.auth.me.invalidate();
      onClose();
    },
  });
  return (
    <ModalFrame
      className="activation-modal"
      title="تفعيل حساب المالك"
      onClose={onClose}
    >
      <button
        className="modal-close icon-button"
        onClick={onClose}
        aria-label="إغلاق"
      >
        <X size={20} />
      </button>
      <span className="sparkle-circle">
        <ShieldCheck size={28} />
      </span>
      <h2>تفعيل حساب المالك</h2>
      <p>
        أدخل رمز التفعيل الخاص المرفق مع تسليم المشروع. يُستخدم مرة واحدة لربط
        الشركة بحسابك المسجّل.
      </p>
      <form
        onSubmit={e => {
          e.preventDefault();
          if (code.trim()) claim.mutate({ code: code.trim() });
        }}
      >
        <label htmlFor="activation-code">رمز التفعيل الخاص</label>
        <input
          id="activation-code"
          type="password"
          autoComplete="off"
          autoFocus
          value={code}
          onChange={e => setCode(e.target.value)}
          placeholder="أدخل رمزك هنا"
          dir="ltr"
        />
        <button
          className="primary-button"
          disabled={!code.trim() || claim.isPending}
        >
          <KeyRound size={17} />
          {claim.isPending ? "جارٍ التحقق…" : "تفعيل الشركة لحسابي"}
        </button>
      </form>
      {claim.error && <p className="inline-error">{claim.error.message}</p>}
      <small>
        لا تحتاج إلى كلمة مرور MT4. لا تمنح المنصة الملكية لأول زائر أو مستخدم
        تلقائياً.
      </small>
    </ModalFrame>
  );
}
