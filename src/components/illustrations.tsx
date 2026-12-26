/**
 * Flat spot illustrations: a soft lavender blob, purple objects with paler faces,
 * a green tick badge and two lime "spark" strokes. Colours come from the --ill-* tokens
 * so they adapt to dark mode. Purely decorative, so hidden from screen readers.
 */
import type { ReactNode } from "react";

const BLOB = "M84 14c24 2 45 12 56 32 11 21 8 46-2 66-11 22-31 34-56 34-27 0-50-11-62-33C9 92 10 66 22 46 34 25 57 12 84 14Z";

function Frame({ size = 160, className, children }: { size?: number; className?: string; children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 160 160" fill="none" aria-hidden className={className}>
      <path d={BLOB} fill="var(--ill-blob)" />
      {children}
    </svg>
  );
}

function Sparks({ x = 0, y = 0 }: { x?: number; y?: number }) {
  return (
    <g transform={`translate(${x} ${y})`} stroke="var(--ill-lime)" strokeWidth={5} strokeLinecap="round">
      <path d="M120 36l6-11" />
      <path d="M128 45l11-4" />
    </g>
  );
}

function TickBadge({ cx, cy, r = 19 }: { cx: number; cy: number; r?: number }) {
  const s = r / 19;
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill="var(--ill-green)" stroke="var(--ill-paper)" strokeWidth={4} />
      <path
        d={`M${cx - 8.5 * s} ${cy + 0.5 * s}l${6 * s} ${6 * s} ${11 * s} ${-12 * s}`}
        stroke="#fff"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

const paper = { fill: "var(--ill-paper)", stroke: "var(--ill-line)", strokeWidth: 2.5, strokeLinejoin: "round" as const };

/** A receipt with a green tick: bill read / everything settled. */
export function ReceiptDoneArt(props: { size?: number; className?: string }) {
  return (
    <Frame {...props}>
      <path d="M48 34a7 7 0 0 1 7-7h44a7 7 0 0 1 7 7v90l-7.25-5-7.25 5-7.25-5-7.25 5-7.25-5-7.25 5-7.25-5-7.25 5Z" {...paper} />
      <g strokeLinecap="round">
        <path d="M60 44h22" stroke="var(--ill-deep)" strokeWidth={5} />
        <path d="M60 58h20M60 70h16M60 82h22" stroke="var(--ill-pale)" strokeWidth={4} />
        <path d="M88 58h8M88 70h8M88 82h8" stroke="var(--ill-light)" strokeWidth={4} />
        <path d="M58 94h38" stroke="var(--ill-pale)" strokeWidth={2} strokeDasharray="3 4" />
        <path d="M60 105h12M84 105h12" stroke="var(--ill-deep)" strokeWidth={4} />
      </g>
      <TickBadge cx={106} cy={113} />
      <Sparks />
    </Frame>
  );
}

/** A receipt inside scan corners with a lime scan line and a camera badge. */
export function ScanBillArt(props: { size?: number; className?: string }) {
  return (
    <Frame {...props}>
      <path d="M56 40a6 6 0 0 1 6-6h36a6 6 0 0 1 6 6v78l-6-4.5-6 4.5-6-4.5-6 4.5-6-4.5-6 4.5-6-4.5-6 4.5Z" {...paper} />
      <g strokeLinecap="round">
        <path d="M66 48h18" stroke="var(--ill-deep)" strokeWidth={4.5} />
        <path d="M66 60h16M66 70h12M66 90h16" stroke="var(--ill-pale)" strokeWidth={4} />
        <path d="M88 60h6M88 70h6M88 90h6" stroke="var(--ill-light)" strokeWidth={4} />
        <path d="M66 102h10M84 102h10" stroke="var(--ill-deep)" strokeWidth={4} />
      </g>
      <rect x={40} y={70} width={80} height={14} rx={4} fill="var(--ill-lime)" opacity={0.3} />
      <path d="M38 78h84" stroke="var(--ill-lime)" strokeWidth={5} strokeLinecap="round" />
      <g stroke="var(--ill-deep)" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round">
        <path d="M42 42v-8a8 8 0 0 1 8-8h8" />
        <path d="M102 26h8a8 8 0 0 1 8 8v8" />
        <path d="M42 112v8a8 8 0 0 0 8 8h8" />
      </g>
      <circle cx={113} cy={118} r={18} fill="var(--ill-mid)" stroke="var(--ill-paper)" strokeWidth={4} />
      <g stroke="#fff" strokeWidth={2.5} strokeLinejoin="round">
        <rect x={103} y={112} width={20} height={14} rx={4} />
        <path d="M108 112l2-3h6l2 3" />
        <circle cx={113} cy={119} r={3.5} />
      </g>
      <Sparks x={4} y={-4} />
    </Frame>
  );
}

/** A notepad and pen: type the bill in by hand. */
export function HandEntryArt(props: { size?: number; className?: string }) {
  return (
    <Frame {...props}>
      <rect x={44} y={32} width={62} height={90} rx={9} {...paper} />
      <g fill="var(--ill-deep)">
        <circle cx={58} cy={32} r={4} />
        <circle cx={71} cy={32} r={4} />
        <circle cx={84} cy={32} r={4} />
        <circle cx={97} cy={32} r={4} />
      </g>
      <g strokeLinecap="round" strokeWidth={4}>
        <path d="M56 52h38M56 64h30M56 76h34M56 88h22" stroke="var(--ill-pale)" />
        <path d="M56 104h14" stroke="var(--ill-deep)" />
      </g>
      <g transform="rotate(38 108 92)">
        <rect x={101} y={50} width={14} height={58} rx={4} fill="var(--ill-mid)" />
        <rect x={101} y={50} width={14} height={11} rx={4} fill="var(--ill-deep)" />
        <path d="M101 108h14l-7 14z" fill="var(--ill-paper)" stroke="var(--ill-line)" strokeWidth={2} strokeLinejoin="round" />
        <path d="M106 118h4l-2 4z" fill="var(--ill-deep)" />
      </g>
      <Sparks />
    </Frame>
  );
}

/** Two people with a green plus badge: saved names. */
export function PeopleArt(props: { size?: number; className?: string }) {
  return (
    <Frame {...props}>
      <circle cx={101} cy={60} r={15} fill="var(--ill-light)" />
      <path d="M75 120c0-17 11.6-30 26-30s26 13 26 30v4H75z" fill="var(--ill-light)" />
      <circle cx={68} cy={66} r={18} fill="var(--ill-mid)" />
      <path d="M36 128c0-20 14.3-36 32-36s32 16 32 36v4H36z" fill="var(--ill-mid)" />
      <circle cx={117} cy={114} r={16} fill="var(--ill-green)" stroke="var(--ill-paper)" strokeWidth={4} />
      <path d="M117 107v14M110 114h14" stroke="#fff" strokeWidth={4} strokeLinecap="round" />
      <Sparks />
    </Frame>
  );
}

/** A wallet with a coin: money still to collect. */
export function WalletArt(props: { size?: number; className?: string }) {
  return (
    <Frame {...props}>
      <rect x={52} y={38} width={58} height={34} rx={6} fill="var(--ill-lime)" transform="rotate(-12 81 55)" />
      <path d="M60 52l40-8.5" stroke="var(--ill-deep)" strokeWidth={3} strokeLinecap="round" opacity={0.35} />
      <rect x={32} y={58} width={94} height={66} rx={14} fill="var(--ill-mid)" />
      <path d="M32 72a14 14 0 0 1 14-14h66a14 14 0 0 1 14 14v3H32z" fill="var(--ill-deep)" />
      <rect x={96} y={80} width={36} height={26} rx={13} fill="var(--ill-deep)" />
      <circle cx={109} cy={93} r={5} fill="var(--ill-paper)" />
      <circle cx={56} cy={118} r={20} fill="var(--ill-lime)" stroke="var(--ill-paper)" strokeWidth={4} />
      <circle cx={56} cy={118} r={13} stroke="var(--ill-deep)" strokeWidth={2} opacity={0.25} />
      <path
        d="M49.5 110.5h13M49.5 115h13M52 110.5c6 0 7.5 9-1.5 9 3 3 6 6 9 8.5"
        stroke="var(--ill-deep)"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Sparks />
    </Frame>
  );
}
