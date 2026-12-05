/** Who publishes a skill: logo, name, and a verified seal when the publisher is verified. */
export function Publisher({
  name,
  logo,
  verified,
  href,
  size = "md",
  onDark = false,
  className = "",
}: {
  name: string;
  logo: string | null;
  verified: boolean;
  /** Link to the publisher: its website, or its GitHub account. */
  href?: string | null;
  size?: "md" | "lg";
  /** On the green mat: light text, white ring around the logo. */
  onDark?: boolean;
  className?: string;
}) {
  const logoSize = size === "lg" ? 28 : 20;
  const Tag = href ? "a" : "span";
  return (
    <Tag
      {...(href ? { href, target: "_blank", rel: "noreferrer", title: name } : {})}
      className={`inline-flex items-center gap-2 min-w-0 ${href ? "hover:underline underline-offset-4" : ""} ${className}`}
    >
      {logo && (
        // eslint-disable-next-line @next/next/no-img-element -- publisher avatar from GitHub
        <img
          src={logo}
          alt=""
          width={logoSize}
          height={logoSize}
          style={{ width: logoSize, height: logoSize }}
          className={`rounded-[5px] flex-none ${onDark ? "ring-1 ring-white/40" : "ring-1 ring-black/10"}`}
        />
      )}
      <span className="truncate font-medium">{name}</span>
      {verified && <VerifiedSeal size={size === "lg" ? 18 : 16} />}
    </Tag>
  );
}

/**
 * The verified seal: a scalloped badge with a check, the shape people already
 * read as "verified" across the web. Only shown when the skill was imported
 * from a repo the verified publisher owns.
 */
export function VerifiedSeal({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="-1 -1 18 18" width={size} height={size} className="flex-none" role="img" aria-label="Verified publisher">
      <title>Verified publisher</title>
      <path
        d="M8 0L10.53 1.9L13.66 2.34L14.1 5.47L16 8L14.1 10.53L13.66 13.66L10.53 14.1L8 16L5.47 14.1L2.34 13.66L1.9 10.53L0 8L1.9 5.47L2.34 2.34L5.47 1.9Z"
        fill="#1d6ff2"
        stroke="#1d6ff2"
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      <path d="M4.9 8.2l2.1 2.1 4.1-4.4" fill="none" stroke="white" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
