import type { Brief } from "@/data/briefs";

export type Font = "sans" | "serif" | "mono";
export type Layout = "center" | "left" | "grid";
export type ButtonStyle = "filled" | "square" | "underline" | "pill";

/**
 * The visual tokens a skill changes. Every output is the same page
 * structure rendered through one of these.
 */
export interface Style {
  ground: string;
  surface: string;
  ink: string;
  muted: string;
  line: string;
  accent: string;
  accentInk: string;
  font: Font;
  radius: number;
  layout: Layout;
  button: ButtonStyle;
  headlineSize: number;
  tracking: number;
  uppercase: boolean;
  shadow: boolean;
  /** Draw 1px rules between sections instead of relying on space. */
  rule: boolean;
}

const fontStack: Record<Font, string> = {
  sans: "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif",
  serif: "Georgia, 'Times New Roman', serif",
  mono: "ui-monospace, Menlo, Consolas, monospace",
};

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function css(s: Style, brief: Brief): string {
  const btnRadius =
    s.button === "pill" ? "999px" : s.button === "square" ? "0" : `${s.radius}px`;
  const btnBg = s.button === "underline" ? "transparent" : s.accent;
  const btnInk = s.button === "underline" ? s.ink : s.accentInk;
  const btnUnderline = s.button === "underline" ? "underline" : "none";
  const btnPad = s.button === "underline" ? "0" : "0 22px";
  const cardBorder = s.rule ? `1px solid ${s.line}` : `1px solid ${s.line}`;
  const cardShadow = s.shadow ? "0 1px 2px rgba(0,0,0,0.06), 0 8px 24px rgba(0,0,0,0.05)" : "none";
  const isMobile = brief.kind === "mobile";
  return `
*{box-sizing:border-box}
html,body{margin:0}
body{background:${s.ground};color:${s.ink};font-family:${fontStack[s.font]};font-size:${isMobile ? 15 : 15}px;line-height:1.45;min-height:${brief.height}px;overflow:hidden}
.wrap{max-width:1120px;margin:0 auto;padding:0 40px}
.b{display:block;height:7px;border-radius:4px;background:${s.muted}}
.bars{display:flex;flex-direction:column;gap:9px}
.nav{display:flex;align-items:center;justify-content:space-between;height:64px;border-bottom:${s.rule ? `1px solid ${s.line}` : "0"}}
.mark{font-weight:${s.font === "serif" ? 400 : 700};font-size:${s.font === "serif" ? 18 : 15}px;letter-spacing:${s.uppercase ? "0.08em" : "0"};${s.uppercase ? "text-transform:uppercase;" : ""}${s.font === "serif" ? "font-style:italic;" : ""}}
.links{display:flex;gap:28px;align-items:center}
.btn{display:inline-flex;align-items:center;height:44px;padding:${btnPad};border-radius:${btnRadius};background:${btnBg};color:${btnInk};font-weight:600;text-decoration:${btnUnderline};text-underline-offset:4px;white-space:nowrap}
.btn.sm{height:36px;padding:${s.button === "underline" ? "0" : "0 14px"};font-size:13px}
.btn.ghost{background:transparent;color:${s.ink};border:1px solid ${s.line};text-decoration:none}
h1{margin:0;font-size:${s.headlineSize}px;line-height:${s.headlineSize >= 80 ? 0.9 : 1.02};letter-spacing:${s.tracking}em;font-weight:${s.font === "serif" ? 400 : 700};${s.uppercase ? "text-transform:uppercase;" : ""}}
h2{margin:0;font-size:${Math.round(s.headlineSize * 0.55)}px;line-height:1.05;letter-spacing:${s.tracking}em;font-weight:${s.font === "serif" ? 400 : 700};${s.uppercase ? "text-transform:uppercase;" : ""}}
.card{background:${s.surface};border:${cardBorder};border-radius:${s.radius}px;box-shadow:${cardShadow};padding:22px}
.rule{height:1px;background:${s.line}}
.muted{color:${s.ink};opacity:0.6}
.accent{color:${s.accent}}
.sw{background:${s.accent}}
.label{font-size:11px;font-weight:600;letter-spacing:${s.uppercase || s.font === "mono" ? "0.08em" : "0.02em"};text-transform:uppercase;opacity:0.7}
.num{font-weight:${s.font === "serif" ? 400 : 700};letter-spacing:${s.tracking}em;font-variant-numeric:tabular-nums}
`;
}

function bars(widths: number[], extra = ""): string {
  return `<div class="bars" ${extra}>${widths
    .map((w) => `<i class="b" style="width:${w}%"></i>`)
    .join("")}</div>`;
}

function nav(s: Style, name: string): string {
  return `<div class="nav"><div class="mark">${esc(name)}</div><div class="links">${bars(
    [100],
    'style="width:40px"'
  )}${bars([100], 'style="width:56px"')}${bars([100], 'style="width:48px"')}<a class="btn sm">Start free</a></div></div>`;
}

function footer(s: Style, name: string): string {
  return `<div class="wrap" style="padding-top:40px;padding-bottom:40px"><div class="rule" style="margin-bottom:24px"></div><div style="display:flex;justify-content:space-between;align-items:center"><div class="mark" style="font-size:13px">${esc(
    name
  )}</div><div style="display:flex;gap:24px">${bars([100], 'style="width:48px"')}${bars(
    [100],
    'style="width:40px"'
  )}${bars([100], 'style="width:56px"')}</div></div></div>`;
}

function landing(s: Style): string {
  const name = "Acme";
  const heroCenter = s.layout === "center";
  const grid = s.layout === "grid";
  const headline = s.font === "serif" ? "Ship faster, with less." : "Ship faster with Acme.";
  const hero = grid
    ? `<div style="display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:24px;padding:72px 0 48px">
        <div style="grid-column:span 8"><h1>Ship faster<br>with Acme.</h1></div>
        <div style="grid-column:span 4;display:flex;flex-direction:column;justify-content:flex-end;gap:18px">${bars([100, 82, 90, 60])}<a class="btn" style="align-self:flex-start">Start free</a></div>
        <div style="grid-column:span 12" class="rule"></div>
      </div>`
    : heroCenter
      ? `<div style="display:flex;flex-direction:column;align-items:center;text-align:center;gap:22px;padding:96px 0 72px;max-width:720px;margin:0 auto"><h1>${headline}</h1>${bars(
          [70, 52],
          'style="width:60%"'
        )}<div style="display:flex;gap:12px"><a class="btn">Start free</a><a class="btn ghost">See a demo</a></div></div>`
      : `<div style="display:flex;flex-direction:column;align-items:flex-start;gap:22px;padding:96px 0 72px;max-width:760px"><h1>${headline}</h1>${bars(
          [100, 76],
          'style="width:70%"'
        )}<div style="display:flex;gap:16px;align-items:center"><a class="btn">Start free</a><a class="btn ghost">See a demo</a></div></div>`;
  const features = `<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:${
    s.rule && s.radius === 0 ? 0 : 20
  }px;padding:0 0 64px">${["01", "02", "03"]
    .map(
      (n) =>
        `<div class="card" style="${s.rule && s.radius === 0 ? "border-right:0;" : ""}display:flex;flex-direction:column;gap:14px;min-height:150px"><div class="label">${n}</div><div style="font-weight:600;font-size:17px">Feature ${n}</div>${bars(
          [90, 70, 80]
        )}</div>`
    )
    .join("")}</div>`;
  const pricing = `<div style="display:flex;justify-content:space-between;align-items:center;gap:32px;padding:0 0 72px"><div style="display:flex;flex-direction:column;gap:12px;max-width:420px"><h2>Simple pricing.</h2>${bars(
    [100, 70]
  )}</div><div style="display:flex;gap:12px">${["$0", "$29", "$99"]
    .map(
      (p, i) =>
        `<div class="card" style="width:150px;display:flex;flex-direction:column;gap:12px;${
          i === 1 ? `border-color:${s.accent};` : ""
        }"><div class="label">Tier</div><div class="num" style="font-size:28px">${p}</div>${bars(
          [80, 60]
        )}</div>`
    )
    .join("")}</div></div>`;
  return `<div class="wrap">${nav(s, name)}${hero}${features}${pricing}</div>${footer(s, name)}`;
}

function pricing(s: Style): string {
  const name = "Acme";
  const centered = s.layout === "center";
  const tiers = ["Free", "Team", "Enterprise"];
  const prices = ["$0", "$29", "$99"];
  return `<div class="wrap">${nav(s, name)}
  <div style="display:flex;flex-direction:column;align-items:${centered ? "center" : "flex-start"};text-align:${centered ? "center" : "left"};gap:18px;padding:64px 0 40px"><h1 style="font-size:${Math.round(
    s.headlineSize * 0.85
  )}px">${s.uppercase ? "Plans" : "Pay for what you ship."}</h1>${bars(
    [60],
    'style="width:360px"'
  )}<div style="display:inline-flex;border:1px solid ${s.line};border-radius:${
    s.button === "pill" ? 999 : s.radius
  }px;padding:3px"><span class="btn sm" style="height:30px">Monthly</span><span class="btn sm ghost" style="height:30px;border:0">Annual</span></div></div>
  <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:${s.rule && s.radius === 0 ? 0 : 16}px;padding-bottom:48px">${tiers
    .map(
      (t, i) =>
        `<div class="card" style="display:flex;flex-direction:column;gap:16px;min-height:280px;${
          i === 1 ? `border-color:${s.accent};${s.shadow ? "" : ""}` : ""
        }${s.rule && s.radius === 0 && i < 2 ? "border-right:0;" : ""}"><div class="label">${t}</div><div class="num" style="font-size:40px">${prices[i]}<span style="font-size:13px;opacity:.6;font-weight:400"> /seat</span></div>${bars(
          [85, 70, 78, 60]
        )}<a class="btn ${i === 1 ? "" : "ghost"}" style="margin-top:auto;justify-content:center">Choose ${t}</a></div>`
    )
    .join("")}</div>
  <div style="padding-bottom:56px">${[0, 1, 2, 3, 4]
    .map(
      () =>
        `<div style="display:grid;grid-template-columns:2fr 1fr 1fr 1fr;gap:16px;align-items:center;padding:14px 0;border-top:1px solid ${s.line}">${bars(
          [60]
        )}<span class="accent">●</span><span class="accent">●</span><span class="accent">●</span></div>`
    )
    .join("")}</div>
  </div>${footer(s, name)}`;
}

function dashboard(s: Style): string {
  const mono = s.font === "mono";
  const stats: [string, string][] = [
    ["Deploys", "4,120"],
    ["Uptime", "98.2%"],
    ["Open PRs", "312"],
    ["Spend", "$8.1k"],
  ];
  const chart = [30, 55, 45, 80, 65, 90, 75, 60, 85, 70, 95, 88];
  return `<div style="display:grid;grid-template-columns:220px minmax(0,1fr);min-height:800px">
  <aside style="border-right:1px solid ${s.line};padding:24px 20px;display:flex;flex-direction:column;gap:22px;background:${s.surface}"><div class="mark">Acme</div><div style="display:flex;flex-direction:column;gap:14px">${[
    "Overview",
    "Deploys",
    "Logs",
    "Billing",
    "Settings",
  ]
    .map(
      (l, i) =>
        `<div style="display:flex;align-items:center;gap:10px;height:32px;padding:0 10px;border-radius:${s.radius}px;${
          i === 0 ? `background:${s.muted};` : ""
        }font-weight:${i === 0 ? 600 : 400}">${l}</div>`
    )
    .join("")}</div></aside>
  <main style="padding:28px 32px;display:flex;flex-direction:column;gap:24px">
    <div style="display:flex;justify-content:space-between;align-items:center"><h2 style="font-size:${mono ? 18 : 26}px">${
      mono ? "overview" : "Overview"
    }</h2><div style="display:flex;gap:10px;align-items:center"><span class="accent" style="font-size:12px">● live</span><a class="btn sm">New deploy</a></div></div>
    <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:${s.rule && s.radius === 0 ? 0 : 14}px">${stats
      .map(
        ([k, v], i) =>
          `<div class="card" style="${s.rule && s.radius === 0 && i < 3 ? "border-right:0;" : ""}display:flex;flex-direction:column;gap:8px"><div class="label">${k}</div><div class="num" style="font-size:30px;${
            i === 1 ? `color:${s.accent}` : ""
          }">${v}</div></div>`
      )
      .join("")}</div>
    <div class="card" style="height:260px;display:flex;align-items:flex-end;gap:8px;padding:24px">${chart
      .map(
        (h) =>
          `<div style="flex:1;height:${h}%;background:${s.accent};border-radius:${Math.min(
            s.radius,
            4
          )}px ${Math.min(s.radius, 4)}px 0 0"></div>`
      )
      .join("")}</div>
    <div class="card" style="padding:0">${["deploy", "build", "test", "deploy"]
      .map(
        (t, i) =>
          `<div style="display:grid;grid-template-columns:120px 1fr 80px 80px;gap:16px;align-items:center;padding:14px 22px;${
            i > 0 ? `border-top:1px solid ${s.line}` : ""
          }"><span style="opacity:.6">12:0${4 - i}:11</span><span>${t} · main</span><span class="accent">ok</span><span style="opacity:.6;text-align:right">2.${i}s</span></div>`
      )
      .join("")}</div>
  </main></div>`;
}

function mobile(s: Style): string {
  const centered = s.layout === "center";
  return `<div style="min-height:844px;display:flex;flex-direction:column;padding:72px 28px 40px;gap:24px;align-items:${
    centered ? "center" : "flex-start"
  };text-align:${centered ? "center" : "left"}">
  <div class="mark">Acme</div>
  <div style="flex:1;display:flex;flex-direction:column;justify-content:center;gap:20px;width:100%;align-items:${
    centered ? "center" : "flex-start"
  }"><div style="width:56px;height:56px;border-radius:${
    s.button === "pill" ? 28 : s.radius
  }px;background:${s.accent}"></div><h1 style="font-size:${Math.min(
    s.headlineSize,
    44
  )}px">${s.font === "serif" ? "Welcome." : s.uppercase ? "Hi." : "Welcome to Acme"}</h1>${bars(
    [100, 72],
    'style="width:80%"'
  )}</div>
  <a class="btn" style="width:100%;justify-content:center;height:52px">Continue</a>
  <div style="font-size:13px;opacity:.6">Already have an account? <u>Sign in</u></div>
  </div>`;
}

function product(s: Style): string {
  const name = "Acme Goods";
  return `<div class="wrap">${nav(s, name)}
  <div style="display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:48px;padding:40px 0 56px">
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px"><div style="grid-column:span 2;height:360px;background:${
      s.muted
    };border-radius:${s.radius}px"></div><div style="height:140px;background:${s.muted};border-radius:${
      s.radius
    }px"></div><div style="height:140px;background:${s.muted};border-radius:${s.radius}px"></div></div>
    <div style="display:flex;flex-direction:column;gap:18px"><div class="label">Chairs</div><h1 style="font-size:${Math.round(
      s.headlineSize * 0.75
    )}px">${s.font === "serif" ? "The chair, No. 1" : "Chair 01"}</h1><div class="num" style="font-size:26px">$420</div>${bars(
      [100, 86, 60]
    )}<div style="display:flex;gap:10px"><span class="btn sm ghost">Oak</span><span class="btn sm ghost" style="border-color:${
      s.accent
    }">Walnut</span></div><a class="btn" style="justify-content:center">Add to cart</a><div class="rule"></div>${[1, 2, 3]
      .map(
        () =>
          `<div style="display:flex;flex-direction:column;gap:8px"><div style="display:flex;justify-content:space-between"><span class="accent">★★★★★</span>${bars(
            [100],
            'style="width:60px"'
          )}</div>${bars([95, 70])}</div>`
      )
      .join("")}</div>
  </div></div>${footer(s, name)}`;
}

/**
 * Render a self-contained HTML document for one brief through one style.
 * No external requests: fonts are system stacks, there are no images.
 */
export function renderOutput(brief: Brief, style: Style): string {
  const body =
    brief.kind === "landing"
      ? landing(style)
      : brief.kind === "pricing"
        ? pricing(style)
        : brief.kind === "dashboard"
          ? dashboard(style)
          : brief.kind === "mobile"
            ? mobile(style)
            : product(style);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=${brief.width}"><title>${esc(
    brief.title
  )}</title><style>${css(style, brief)}</style></head><body>${body}</body></html>`;
}
