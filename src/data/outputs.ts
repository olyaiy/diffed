/**
 * Where an output lives. For now every output is a static screenshot in
 * public/mock/<example>/<skill>.jpg ("plain" is the no-skill run). These are
 * placeholder images collected for local prototyping only; they are kept
 * out of git and must not ship.
 */
export function outputSrc(exampleId: string, skillId?: string): string {
  return `/mock/${exampleId}/${skillId ?? "plain"}.jpg`;
}
