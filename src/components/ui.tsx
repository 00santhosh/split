"use client";

import { AltArrowLeftIcon, CloseIcon, MinusIcon, AddIcon } from "@solar-icons/react/linear";
import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { formatMoney, type Paise } from "@/lib/money";

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

/* ---------- Buttons ---------- */

type Variant = "primary" | "outline" | "secondary" | "ghost" | "danger";
const variants: Record<Variant, string> = {
  primary: "bg-brand text-white shadow-xs hover:bg-brand-2 disabled:opacity-40",
  outline: "border border-brand-ink bg-surface text-brand-ink hover:bg-brand-tint disabled:opacity-40",
  secondary: "bg-brand-tint text-brand-ink hover:bg-brand-tint-2 disabled:opacity-40",
  ghost: "text-brand-ink hover:bg-brand-tint disabled:opacity-40",
  danger: "bg-danger text-white hover:opacity-90 disabled:opacity-40",
};

/** Shared look for buttons and button-styled links. */
export function buttonClass(variant: Variant = "secondary", className?: string) {
  return cx(
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 text-[15px] font-semibold transition-colors disabled:cursor-not-allowed",
    variants[variant],
    className,
  );
}

export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden className={cx("inline-block size-[18px] animate-spin rounded-full border-2 border-current border-r-transparent", className)} />;
}

export function Button({
  variant = "secondary",
  icon,
  loading,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: ReactNode; loading?: boolean }) {
  return (
    <button type="button" {...rest} disabled={rest.disabled || loading} className={buttonClass(variant, className)}>
      {loading ? <Spinner /> : icon}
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
      className={cx("inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink hover:bg-brand-tint disabled:opacity-40", className)}
    >
      {children}
    </button>
  );
}

/* ---------- Surfaces ---------- */

/** White card with a hairline border and a soft, even shadow. */
export function Card({ className, children, as: As = "div" }: { className?: string; children: ReactNode; as?: "div" | "section" | "li" }) {
  return <As className={cx("rounded-card border border-card-border bg-surface shadow-card", className)}>{children}</As>;
}

/** Round lavender disc holding a purple icon. */
export function IconDisc({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span aria-hidden className={cx("inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-tint text-brand-ink", className)}>
      {children}
    </span>
  );
}

/** Rounded lavender square holding a purple icon. */
export function IconTile({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span aria-hidden className={cx("inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-tint text-brand-ink", className)}>
      {children}
    </span>
  );
}

/** Initial in a coloured circle, for a person. */
export function Avatar({ name, color, size = "md" }: { name: string; color: string; size?: "sm" | "md" | "lg" }) {
  const s = { sm: "size-7 text-xs", md: "size-10 text-[15px]", lg: "size-12 text-lg" }[size];
  return (
    <span aria-hidden className={cx("inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white", s)} style={{ background: color }}>
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

/** Page title bar: optional back link, centred title, balanced spacer. */
export function TitleBar({ title, backHref, onBack, right }: { title: string; backHref?: string; onBack?: () => void; right?: ReactNode }) {
  return (
    <div className="flex items-center gap-2 py-2">
      {backHref ? (
        <Link href={backHref} onClick={onBack} aria-label="Back" className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-brand-tint">
          <AltArrowLeftIcon className="size-6" />
        </Link>
      ) : (
        <span className="size-11 shrink-0" />
      )}
      <h1 className="min-w-0 flex-1 truncate text-center text-xl font-semibold tracking-tight">{title}</h1>
      <span className="flex size-11 shrink-0 items-center justify-center">{right}</span>
    </div>
  );
}

/** Big screen heading with a supporting line, as on the reference upload screen. */
export function ScreenHeading({ title, children, id }: { title: string; children?: ReactNode; id?: string }) {
  return (
    <div>
      <h2 id={id} className="font-display text-2xl font-semibold leading-8 tracking-[-0.04em]">{title}</h2>
      {children && <p className="mt-1 text-[14px] leading-5 text-ink-2">{children}</p>}
    </div>
  );
}

export function SectionTitle({ children, id, right }: { children: ReactNode; id?: string; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 id={id} className="font-display text-base font-semibold tracking-[-0.03em]">{children}</h2>
      {right}
    </div>
  );
}

/* ---------- Timeline (numbered steps or progress) ---------- */

export type TimelineStep = { title: string; text?: string; state?: "done" | "active" | "todo"; icon?: ReactNode };

export function Timeline({ steps, numbered }: { steps: TimelineStep[]; numbered?: boolean }) {
  return (
    <ol>
      {steps.map((s, i) => {
        const last = i === steps.length - 1;
        const state = s.state ?? "done";
        return (
          <li key={s.title} className="flex gap-3">
            <div className="flex flex-col items-center gap-1 pb-1" aria-hidden>
              {numbered ? (
                <span className="inline-flex size-6 items-center justify-center rounded-full bg-brand font-display text-xs font-semibold text-white">{i + 1}</span>
              ) : state === "done" ? (
                <span className="inline-flex size-6 items-center justify-center rounded-full bg-ok-fill text-white">
                  <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><path d="M6 12.5l4 4 8-9" /></svg>
                </span>
              ) : state === "active" ? (
                <span className="inline-flex size-6 items-center justify-center rounded-full bg-brand-2 text-white">
                  <Spinner className="size-3.5 border-[1.5px]" />
                </span>
              ) : (
                <span className="inline-flex size-6 items-center justify-center rounded-full border-[1.5px] border-line-strong bg-surface">
                  <span className="size-2 rounded-full bg-line-strong" />
                </span>
              )}
              {!last && (
                <span
                  className={cx(
                    "w-0.5 flex-1 rounded-full",
                    numbered ? "w-px bg-brand" : state === "done" ? "bg-ok-fill" : "bg-line",
                  )}
                />
              )}
            </div>
            <div className={cx("min-w-0 flex-1 pt-0.5", !last && "pb-4")}>
              <div className={cx("flex items-center gap-2", !!s.icon && "gap-3")}>
                {s.icon}
                <div className="min-w-0">
                  <p
                    className={cx(
                      "text-[13px] leading-[18px]",
                      numbered ? "font-normal text-ink" : "font-semibold",
                      !numbered && state === "active" && "text-brand-ink",
                      !numbered && state === "todo" && "font-medium text-ink-3",
                    )}
                  >
                    {s.title}
                  </p>
                  {s.text && <p className="mt-0.5 text-xs leading-[18px] text-ink-2">{s.text}</p>}
                </div>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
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
  const c = color ?? "var(--brand)";
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={ariaLabel}
      onClick={onClick}
      className={cx(
        "inline-flex min-h-11 items-center gap-2 rounded-full border px-3.5 text-[14px] font-medium transition-colors",
        selected ? "border-transparent" : "border-line bg-surface shadow-xs hover:border-line-strong",
        className,
      )}
      style={
        selected
          ? { background: `color-mix(in srgb, ${c} 14%, var(--surface))`, boxShadow: `inset 0 0 0 1.5px ${c}` }
          : undefined
      }
    >
      <span aria-hidden className="inline-flex size-[18px] items-center justify-center rounded-full" style={{ background: c }}>
        {selected && (
          <svg viewBox="0 0 24 24" className="size-3 text-white" fill="none" stroke="currentColor" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round"><path d="M6 12.5l4 4 8-9" /></svg>
        )}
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
    <div className="inline-flex items-center rounded-full border border-line bg-surface shadow-xs" role="group" aria-label={label}>
      <IconButton label={`One less for ${label}`} className="text-brand-ink" disabled={value <= min} onClick={() => onChange(value - 1)}>
        <MinusIcon className="size-5" />
      </IconButton>
      <span className="money w-7 text-center text-[15px] font-semibold" aria-live="polite">
        {value}
      </span>
      <IconButton label={`One more for ${label}`} className="text-brand-ink" disabled={value >= max} onClick={() => onChange(value + 1)}>
        <AddIcon className="size-5" />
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
      className="m-0 mt-auto w-full max-w-none rounded-t-[28px] bg-surface p-0 shadow-card sm:m-auto sm:max-w-md sm:rounded-card"
    >
      {open && (
        <div className="flex max-h-[85dvh] flex-col">
          <span aria-hidden className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-line-strong sm:hidden" />
          <div className="flex items-center justify-between gap-2 py-1 pl-5 pr-2">
            <h2 className="font-display text-lg font-semibold tracking-[-0.03em]">{title}</h2>
            <IconButton label="Close" onClick={onClose}>
              <CloseIcon className="size-6" />
            </IconButton>
          </div>
          <div className="overflow-y-auto px-5 pb-5 pt-1">{children}</div>
          {footer && <div className="flex gap-3 border-t border-line px-5 py-3 pb-[max(12px,env(safe-area-inset-bottom))]">{footer}</div>}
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
              <Button variant="outline" className="flex-1" onClick={() => close(false)}>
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
            <div key={toast.key} className="rounded-xl bg-ink px-4 py-3 text-[15px] font-medium text-bg shadow-card">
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
      <span className="mb-1.5 block text-[13px] font-semibold text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-[13px] text-ink-2">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "min-h-12 w-full rounded-xl border border-line-strong bg-surface px-3.5 text-[16px] text-ink placeholder:text-ink-3 focus:border-brand-2 focus:outline-none focus:ring-4 focus:ring-brand-tint-2";

export function StatusBadge({ status }: { status: "draft" | "waiting" | "settled" }) {
  const map = {
    draft: { label: "Draft", cls: "bg-surface-2 text-ink-2 ring-1 ring-inset ring-line", dot: "bg-ink-3" },
    waiting: { label: "Waiting for payment", cls: "bg-warn-bg text-warn", dot: "bg-warn" },
    settled: { label: "Settled", cls: "bg-ok-bg text-ok", dot: "bg-ok" },
  } as const;
  const s = map[status];
  return (
    <span className={cx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold", s.cls)}>
      <span aria-hidden className={cx("size-1.5 rounded-full", s.dot)} />
      {s.label}
    </span>
  );
}
