import type { Output } from "@/db/catalog";
import { UNKNOWN_MODEL, modelLabel } from "@/lib/model";
import { CLAUDE } from "./agent-logos";
import "./folder-tab.css";

interface Props {
  /** "With Huashu Design" */
  title: string;
  /** The design in the picture above. Null when there isn't one yet. */
  output: Output | null | undefined;
  /** For the picture made without the skill: a pale tab, so the other one stands out. */
  plain?: boolean;
}

/**
 * A folder tab sticking out from under a picture: which model made it (if known) and
 * what it shows, linked to the real page. Goes inside a `.folder` figure, after the picture.
 */
export function FolderTab({ title, output, plain = false }: Props) {
  const className = `folder-tab ${plain ? "folder-plain" : ""}`;
  if (!output) {
    return (
      <figcaption>
        <span className={className}>
          <strong>{title}</strong>
        </span>
      </figcaption>
    );
  }
  const model = output.model === UNKNOWN_MODEL ? null : modelLabel(output.model);
  const isClaude = output.model.startsWith("claude-");
  // Only there when the skill has been updated since.
  const name = output.olderVersion ? `${title}, older version` : title;
  return (
    <figcaption>
      <a
        href={output.live}
        target="_blank"
        rel="noreferrer"
        className={className}
        title={output.olderVersion ? `Made with version ${output.olderVersion} of the skill` : undefined}
        aria-label={`${model ? `${model}, ` : ""}${name}. Open live design`}
      >
        <span className="folder-text">
          <span>
            {model && (
              <span className="folder-model">
                {isClaude && (
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d={CLAUDE} />
                  </svg>
                )}
                {/* The logo already says Claude. */}
                {isClaude ? model.replace(/^Claude /, "") : model}
              </span>
            )}
            <strong>{name}</strong>
          </span>
        </span>
        <svg className="folder-arrow" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M2.5 9.5l7-7M4 2.5h5.5V8" />
        </svg>
      </a>
    </figcaption>
  );
}
