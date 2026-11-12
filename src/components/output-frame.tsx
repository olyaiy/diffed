import { FRAME } from "@/data/examples";

interface Props {
  /** Poster image. Null shows an empty frame. */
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
      {!src ? (
        <div className="absolute inset-0 grid place-items-center bg-ground-2 text-ink-3 text-[13px]">No design yet</div>
      ) : (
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
      )}
    </div>
  );
}
