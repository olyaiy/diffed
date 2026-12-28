const ANGLES = [15, 30, 45, 60, 75];
const REACH = 4000;

/**
 * The hero ground: a green cutting mat with a ruled frame, a fine and a
 * coarse grid, angle guides fanning out from the bottom-left corner and
 * soft bands of shade across it. Purely decorative.
 *
 * With `clearCorner`, the grid isn't printed in the top-left corner and the
 * green is even there, so white text on it stays readable. SkillHeading sets
 * how many rows are left blank.
 */
export function CuttingMat({ clearCorner = false }: { clearCorner?: boolean }) {
  return (
    <div aria-hidden="true" className={`absolute inset-0 overflow-hidden ${clearCorner ? "mat-clear" : ""}`}>
      <div className="mat-shade" />
      {clearCorner && (
        <>
          <div className="mat-even" />
          <div className="mat-frame" />
        </>
      )}

      <div className="mat-ruler mat-ruler-x">
        {Array.from({ length: 48 }, (_, i) => (
          <span key={i}>{i}</span>
        ))}
      </div>
      <div className="mat-ruler mat-ruler-y">
        {Array.from({ length: 32 }, (_, i) => (
          <span key={i}>{i}</span>
        ))}
      </div>

      <div className="mat-grid">
        {/* Flipped so the origin is the bottom-left corner, like the mat's own. */}
        <svg className="absolute inset-0 w-full h-full" style={{ transform: "scaleY(-1)" }}>
          {ANGLES.map((deg) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <line
                key={deg}
                x1={0}
                y1={0}
                x2={Math.cos(rad) * REACH}
                y2={Math.sin(rad) * REACH}
                stroke="#fff"
                strokeWidth={deg === 45 ? 1.25 : 1}
                strokeOpacity={deg === 45 ? 0.6 : 0.3}
                strokeDasharray={deg === 45 ? undefined : "5 5"}
              />
            );
          })}
        </svg>
        {ANGLES.map((deg) => {
          const rad = (deg * Math.PI) / 180;
          return (
            <span
              key={deg}
              className="absolute font-mono text-[9px] text-white/60 hidden md:block"
              style={{ left: Math.cos(rad) * 150 + 6, bottom: Math.sin(rad) * 150 + 2 }}
            >
              {deg}°
            </span>
          );
        })}
      </div>
    </div>
  );
}
