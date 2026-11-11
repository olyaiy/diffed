export function Footer() {
  return (
    <footer className="border-t border-line mt-auto">
      <div className="max-w-[1200px] mx-auto p-6 flex justify-between gap-4 flex-wrap text-[13px] text-ink-3">
        <span>Diffed · iteration 1 · mock skills, mock outputs</span>
        <div className="flex gap-5">
          <a href="#" className="text-ink-3 hover:text-ink">
            Method
          </a>
          <a href="#" className="text-ink-3 hover:text-ink">
            Submit
          </a>
          <a href="#" className="text-ink-3 hover:text-ink">
            GitHub
          </a>
        </div>
      </div>
    </footer>
  );
}
