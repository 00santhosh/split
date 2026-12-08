import { ImageResponse } from "next/og";

const SIZES = [180, 192, 512];

export function generateStaticParams() {
  return SIZES.map((size) => ({ size: String(size) }));
}

/** App icon: a till receipt split down the middle in the two person colours. Drawn at build time. */
export async function GET(_req: Request, ctx: { params: Promise<{ size: string }> }) {
  const { size: raw } = await ctx.params;
  const size = SIZES.includes(Number(raw)) ? Number(raw) : 192;
  const u = size / 100;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#16181d" }}>
        <div style={{ display: "flex", flexDirection: "column", width: 46 * u, height: 58 * u, background: "#fffdf7", borderRadius: 3 * u, padding: 6 * u, gap: 4.5 * u }}>
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} style={{ display: "flex", height: 4 * u, gap: 3 * u }}>
              <div style={{ width: 6 * u, height: 4 * u, borderRadius: 1 * u, background: i % 2 ? "#f0603f" : "#2f6fed" }} />
              <div style={{ flex: 1, height: 4 * u, borderRadius: 1 * u, background: "#d9d4c7" }} />
            </div>
          ))}
        </div>
      </div>
    ),
    { width: size, height: size },
  );
}
