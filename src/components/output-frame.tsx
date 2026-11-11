interface Props {
  src: string;
  /** Viewport the output was made for; sets the aspect ratio. */
  width: number;
  height: number;
  className?: string;
  title: string;
  /** Load straight away instead of when scrolled near. */
  eager?: boolean;
}

/** One output, scaled to fit its container at the brief's aspect ratio. */
export function OutputFrame({ src, width, height, className = "", title, eager = false }: Props) {
  return (
    <div className={`relative overflow-hidden ${className}`} style={{ aspectRatio: `${width} / ${height}` }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- static mock screenshots, sized by the container */}
      <img
        src={src}
        alt={title}
        width={width}
        height={height}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        draggable={false}
        className="absolute inset-0 w-full h-full object-cover object-top"
      />
    </div>
  );
}
