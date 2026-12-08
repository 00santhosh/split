"use client";

import { Check, LoaderCircle, Minus, Plus, X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { formatMoney, type Paise } from "@/lib/money";

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

/* ---------- Buttons ---------- */

type Variant = "primary" | "secondary" | "ghost" | "danger";
const variants: Record<Variant, string> = {
  primary: "bg-ink text-bg hover:opacity-90 disabled:opacity-40",
  secondary: "bg-surface text-ink border border-line-strong hover:border-ink disabled:opacity-40",
  ghost: "text-ink hover:bg-ink/5 disabled:opacity-40",
  danger: "bg-danger text-white hover:opacity-90 disabled:opacity-40",
};

export function Button({
  variant = "secondary",
  icon,
  loading,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: ReactNode; loading?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled || loading}
      className={cx(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-medium transition-[opacity,border-color,background-color] disabled:cursor-not-allowed",
        variants[variant],
        className,
      )}
    >
      {loading ? <LoaderCircle aria-hidden className="size-[18px] animate-spin" /> : icon}
      {children}
    </button>
  );
}

export function IconButton({
  label,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={cx("inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-ink hover:bg-ink/5 disabled:opacity-40", className)}
    >
      {children}
    </button>
  );
}

/* ---------- Money ---------- */

export function Money({ value, className, sign }: { value: Paise; className?: string; sign?: boolean }) {
  return <span className={cx("money", className)}>{formatMoney(value, { sign })}</span>;
}

/* ---------- Chips ---------- */

/** Toggle chip tinted with a person / split colour. Text stays in ink colour for contrast; the colour is a dot + tint. */
export function Chip({
  color,
  selected,
  onClick,
  children,
  className,
  ariaLabel,
}: {
  color?: string;
  selected?: boolean;
  onClick?: () => void;
  children: ReactNode;
  className?: string;
  ariaLabel?: string;
}) {
  const c = color ?? "var(--ink)";
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={ariaLabel}
      onClick={onClick}
      className={cx(
        "inline-flex min-h-11 items-center gap-2 rounded-full border px-3.5 text-[15px] font-medium transition-colors",
        selected ? "border-transparent" : "border-line-strong bg-surface hover:border-ink",
        className,
      )}
      style={
        selected
          ? { background: `color-mix(in srgb, ${c} 16%, var(--surface))`, boxShadow: `inset 0 0 0 2px ${c}` }
          : undefined
      }
    >
      <span aria-hidden className="inline-flex size-4 items-center justify-center rounded-full" style={{ background: c }}>
        {selected && <Check className="size-3 text-white" strokeWidth={3} />}
      </span>
      {children}
    </button>
  );
}

/* ---------- Stepper ---------- */

export function Stepper({
  value,
  onChange,
  min = 0,
  max,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max: number;
  label: string;
}) {
  return (
    <div className="inline-flex items-center rounded-xl border border-line-strong bg-surface" role="group" aria-label={label}>
      <IconButton label={`One less for ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>
        <Minus className="size-4" />
      </IconButton>
      <span className="money w-7 text-center text-[15px]" aria-live="polite">
        {value}
      </span>
      <IconButton label={`One more for ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
        <Plus className="size-4" />
      </IconButton>
    </div>
  );
}

/* ---------- Dialog (bottom sheet on phones, centred card on desktop) ---------- */

export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-label={title}
      className="m-0 mt-auto w-full max-w-none rounded-t-2xl bg-surface p-0 shadow-card sm:m-auto sm:max-w-md sm:rounded-2xl"
    >
      {open && (
        <div className="flex max-h-[85dvh] flex-col">
          <div className="flex items-center justify-between gap-2 border-b border-line py-1 pl-5 pr-2">
            <h2 className="text-lg font-semibold">{title}</h2>
            <IconButton label="Close" onClick={onClose}>
              <X className="size-5" />
            </IconButton>
          </div>
          <div className="overflow-y-auto px-5 py-4">{children}</div>
          {footer && <div className="flex gap-2 border-t border-line px-5 py-3 pb-[max(12px,env(safe-area-inset-bottom))]">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

/* ---------- Confirm (in-app, replaces window.confirm) ---------- */

type ConfirmOpts = { title: string; message?: string; confirmLabel?: string; danger?: boolean };
const ConfirmContext = createContext<(o: ConfirmOpts) => Promise<boolean>>(async () => false);
const ToastContext = createContext<(msg: string) => void>(() => {});

export function AppProviders({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const [toast, setToast] = useState<{ msg: string; key: number } | null>(null);

  const confirm = useCallback(
    (o: ConfirmOpts) => new Promise<boolean>((resolve) => setPending({ ...o, resolve })),
    [],
  );
  const close = (v: boolean) => {
    pending?.resolve(v);
    setPending(null);
  };
  const showToast = useCallback((msg: string) => setToast({ msg, key: Date.now() }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <ConfirmContext.Provider value={confirm}>
      <ToastContext.Provider value={showToast}>
        {children}
        <Sheet
          open={!!pending}
          onClose={() => close(false)}
          title={pending?.title ?? ""}
          footer={
            <>
              <Button className="flex-1" onClick={() => close(false)}>
                Cancel
              </Button>
              <Button className="flex-1" variant={pending?.danger ? "danger" : "primary"} onClick={() => close(true)}>
                {pending?.confirmLabel ?? "OK"}
              </Button>
            </>
          }
        >
          <p className="text-ink-2">{pending?.message}</p>
        </Sheet>
        <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-28 z-50 flex justify-center px-4">
          {toast && (
            <div key={toast.key} className="rounded-xl bg-ink px-4 py-3 text-[15px] text-bg shadow-card">
              {toast.msg}
            </div>
          )}
        </div>
      </ToastContext.Provider>
    </ConfirmContext.Provider>
  );
}

export const useConfirm = () => useContext(ConfirmContext);
export const useToast = () => useContext(ToastContext);

/* ---------- Form field ---------- */

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-ink-2">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-sm text-ink-2">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "min-h-11 w-full rounded-xl border border-line-strong bg-surface px-3 text-[16px] text-ink placeholder:text-ink-2/70 focus:border-ink focus:outline-none focus-visible:outline-2";

export function StatusBadge({ status }: { status: "draft" | "waiting" | "settled" }) {
  const map = {
    draft: { label: "Draft", cls: "bg-ink/8 text-ink-2" },
    waiting: { label: "Waiting for payment", cls: "bg-warn-bg text-warn" },
    settled: { label: "Settled", cls: "bg-ok-bg text-ok" },
  } as const;
  const s = map[status];
  return <span className={cx("inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold", s.cls)}>{s.label}</span>;
}
