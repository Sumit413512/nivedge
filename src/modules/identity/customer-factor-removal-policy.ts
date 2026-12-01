/**
 * Chooses the single verified factor normal account settings may remove from a
 * given factor set. The choice is deterministic and independent of provider
 * return order, so concurrent removal requests for the same snapshot converge
 * on one factor instead of deleting different factors.
 */
export function customerFactorRemovalCandidate(
  factorIds: readonly string[]
): string | null {
  const unique = [...new Set(factorIds)];
  if (unique.length <= 1) return null;
  unique.sort((left, right) => left < right ? -1 : left > right ? 1 : 0);
  return unique[0] ?? null;
}

export function canRemoveCustomerFactor(
  factorIds: readonly string[],
  factorId: string
): boolean {
  return customerFactorRemovalCandidate(factorIds) === factorId;
}
