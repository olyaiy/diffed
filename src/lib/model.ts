/** What runs uploaded before the model was required were saved as. */
export const UNKNOWN_MODEL = "manual";

/** "claude-opus-5-5" → "Claude Opus 5.5". IDs it doesn't recognise are shown as they are. */
export function modelLabel(id: string): string {
  if (id === UNKNOWN_MODEL) return "Model not recorded";
  const m = id.match(/^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?$/);
  if (!m) return id;
  return `Claude ${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}${m[3] ? `.${m[3]}` : ""}`;
}
