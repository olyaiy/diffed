import Link from "next/link";

export function Footer() {
  return (
    <footer className="border-t border-line mt-auto">
      <div className="max-w-[1200px] mx-auto p-6 flex justify-between gap-4 flex-wrap text-[13px] text-ink-3">
        <span>Diffed · design skills, side by side</span>
        <div className="flex gap-5">
          <Link href="/skills" className="text-ink-3 hover:text-ink">
            Skills
          </Link>
          <span>
            Sticker icons by{" "}
            <a href="https://www.figma.com/community/file/1166831539721848736" target="_blank" rel="noreferrer" className="text-ink-3 hover:text-ink">
              480 Design
            </a>{" "}
            (
            <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer" className="text-ink-3 hover:text-ink">
              CC BY 4.0
            </a>
            )
          </span>
        </div>
      </div>
    </footer>
  );
}
