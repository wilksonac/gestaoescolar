/**
 * Clean Portuguese pluralization helper.
 * Example: pluralize(1, "turma", "turmas") -> "1 turma"
 */
export function pluralize(
  count: number,
  singular: string,
  plural: string
): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
