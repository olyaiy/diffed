/**
 * Where an output lives. For now every output is a static screenshot in
 * public/mock/<brief>/<skill>.jpg ("plain" is the no-skill run). These are
 * placeholder images collected for local prototyping only; they are kept
 * out of git and must not ship.
 */
export function outputSrc(briefId: string, skillId?: string): string {
  return `/mock/${briefId}/${skillId ?? "plain"}.jpg`;
}
