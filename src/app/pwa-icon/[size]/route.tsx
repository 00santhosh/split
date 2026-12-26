import { ImageResponse } from "next/og";

const SIZES = [180, 192, 512];

export function generateStaticParams() {
  return SIZES.map((size) => ({ size: String(size) }));
}

/** App icon: a white receipt with a green tick on the brand purple. Drawn at build time. */
export async function GET(_req: Request, ctx: { params: Promise<{ size: string }> }) {
  const { size: raw } = await ctx.params;
  const size = SIZES.includes(Number(raw)) ? Number(raw) : 192;
  const u = size / 100;
  const row = (w: number, color: string) => <div style={{ width: w * u, height: 4.5 * u, borderRadius: 3 * u, background: color }} />;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#4d2796", position: "relative" }}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: 44 * u,
            height: 56 * u,
            background: "#ffffff",
            borderRadius: 6 * u,
            padding: 7 * u,
            gap: 5 * u,
            marginRight: 4 * u,
          }}
        >
          {row(18, "#4d2796")}
          <div style={{ display: "flex", justifyContent: "space-between" }}>{row(16, "#d9ccfa")}{row(6, "#a98bf0")}</div>
          <div style={{ display: "flex", justifyContent: "space-between" }}>{row(12, "#d9ccfa")}{row(6, "#a98bf0")}</div>
          <div style={{ display: "flex", justifyContent: "space-between" }}>{row(16, "#d9ccfa")}{row(6, "#a98bf0")}</div>
        </div>
        <div
          style={{
            position: "absolute",
            left: 56 * u,
            top: 56 * u,
            width: 24 * u,
            height: 24 * u,
            borderRadius: 12 * u,
            background: "#079455",
            border: `${3 * u}px solid #4d2796`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              width: 5.5 * u,
              height: 10 * u,
              borderRight: `${2.6 * u}px solid #ffffff`,
              borderBottom: `${2.6 * u}px solid #ffffff`,
              transform: "rotate(45deg)",
              marginTop: -2 * u,
            }}
          />
        </div>
        <div style={{ position: "absolute", left: 70 * u, top: 20 * u, width: 4 * u, height: 9 * u, borderRadius: 2 * u, background: "#c6f432", transform: "rotate(30deg)" }} />
        <div style={{ position: "absolute", left: 76 * u, top: 30 * u, width: 9 * u, height: 4 * u, borderRadius: 2 * u, background: "#c6f432", transform: "rotate(-20deg)" }} />
      </div>
    ),
    { width: size, height: size },
  );
}
