import { FRAME } from "@/data/examples";

interface Props {
  /** Poster image. Null shows a grey skeleton page until a real design is uploaded. */
  src: string | null;
  className?: string;
  title: string;
  /** Load straight away instead of when scrolled near. */
  eager?: boolean;
}

/** One output, scaled to fit its container. */
export function OutputFrame({ src, className = "", title, eager = false }: Props) {
  return (
    <div className={`relative overflow-hidden ${className}`} style={{ aspectRatio: `${FRAME.width} / ${FRAME.height}` }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- posters live on the R2 origin, sized by the container
        <img
          src={src}
          alt={title}
          width={FRAME.width}
          height={FRAME.height}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          draggable={false}
          className="absolute inset-0 w-full h-full object-cover object-top"
        />
      ) : (
        <SkeletonPage />
      )}
    </div>
  );
}

/**
 * A grey wireframe of a landing page, so a missing design reads as "not here
 * yet" rather than broken. Sized in percentages so it works from thumbnail to
 * full width.
 */
function SkeletonPage() {
  // [left, top, width, height] in % of the frame, and a shade.
  const blocks: [number, number, number, number, string][] = [
    // nav
    [6, 5, 9, 3.2, "#cfcfcb"],
    [55, 5.4, 6, 2.4, "#dcdcd9"],
    [63, 5.4, 6, 2.4, "#dcdcd9"],
    [71, 5.4, 6, 2.4, "#dcdcd9"],
    [80, 4.6, 14, 4, "#c2c2bd"],
    // headline, two lines
    [6, 20, 46, 7.5, "#cacac6"],
    [6, 30, 34, 7.5, "#cacac6"],
    // body copy
    [6, 42, 42, 2.4, "#dcdcd9"],
    [6, 46, 32, 2.4, "#dcdcd9"],
    // buttons
    [6, 53, 15, 6, "#bdbdb8"],
    [23, 53, 13, 6, "#e3e3e0"],
    // hero image
    [58, 18, 36, 42, "#e2e2df"],
    // cards
    [6, 69, 27.3, 25, "#e6e6e3"],
    [36.35, 69, 27.3, 25, "#e6e6e3"],
    [66.7, 69, 27.3, 25, "#e6e6e3"],
    // card lines
    [9, 73, 8, 3, "#d4d4d0"],
    [9, 79, 20, 2.2, "#dcdcd9"],
    [39.35, 73, 8, 3, "#d4d4d0"],
    [39.35, 79, 20, 2.2, "#dcdcd9"],
    [69.7, 73, 8, 3, "#d4d4d0"],
    [69.7, 79, 20, 2.2, "#dcdcd9"],
  ];
  return (
    <div className="absolute inset-0 bg-[#f1f1ef]" style={{ containerType: "size" }} role="img" aria-label="Placeholder: no design yet">
      {blocks.map(([left, top, width, height, color], i) => (
        <div
          key={i}
          className="absolute rounded-[3px]"
          style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%`, background: color }}
        />
      ))}
      <span
        className="absolute right-[2.5%] bottom-[3%] rounded-[3px] bg-white/85 px-[0.6em] py-[0.25em] font-mono uppercase tracking-wide text-[#85857f]"
        style={{ fontSize: "clamp(8px, 2.2cqw, 14px)" }}
      >
        Placeholder
      </span>
    </div>
  );
}
