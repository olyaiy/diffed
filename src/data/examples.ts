export interface Example {
  id: string;
  /** Short label shown under a thumbnail. */
  label: string;
}

/**
 * The pages each skill is shown on. Every skill has one output per example,
 * and so does the no-skill run, so any two can be put side by side.
 */
export const examples: Example[] = [
  { id: "ai-landing", label: "Example 01" },
  { id: "fintech", label: "Example 02" },
  { id: "productivity", label: "Example 03" },
  { id: "devtools", label: "Example 04" },
];

/** Every output is a desktop page shown in the same frame. */
export const FRAME = { width: 1600, height: 1138 };

export function getExample(id: string): Example | undefined {
  return examples.find((e) => e.id === id);
}
