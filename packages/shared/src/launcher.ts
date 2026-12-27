// Ranks the landing page launcher's results, like a desktop launcher: names
// that start with the query first, then other matches, each in their resting
// order.

const SEPARATOR = "|";

/** Joins what a result can be found by into one lowercase string. */
export function joinTerms(terms: (string | undefined)[]): string {
  return terms
    .filter((term): term is string => Boolean(term))
    .map((term) => term.toLowerCase().replaceAll(SEPARATOR, " "))
    .join(SEPARATOR);
}

/** Keys of the results matching a query, best first. The first term is the name. */
export function rankResults(
  results: { key: string; rank: number; terms: string }[],
  query: string
): string[] {
  const needle = query.trim().toLowerCase().replaceAll(SEPARATOR, " ");

  return results
    .flatMap((result) => {
      const score = getScore(result.terms, needle);
      return score === undefined ? [] : [{ ...result, score }];
    })
    .toSorted((a, b) => a.score - b.score || a.rank - b.rank)
    .map(({ key }) => key);
}

function getScore(joined: string, needle: string): number | undefined {
  if (!needle) return 0;
  const terms = joined.split(SEPARATOR);
  if (terms[0]?.startsWith(needle)) return 0;
  if (terms.some((term) => term.startsWith(needle))) return 1;
  if (
    terms.some((term) =>
      term.split(/\s+/).some((word) => word.startsWith(needle))
    )
  )
    return 2;
  if (terms.some((term) => term.includes(needle))) return 3;
  return undefined;
}
