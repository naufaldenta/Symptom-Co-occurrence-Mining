export type Transaction = string[];

export interface FrequentItemset {
  items: string[];
  support: number;
  count: number;
}

export interface AssociationRule {
  antecedent: string[];
  consequent: string[];
  support: number;
  confidence: number;
  lift: number;
  leverage?: number;
  conviction?: number;
}

export interface AprioriParams {
  minSupport: number;
  minConfidence: number;
  maxLen?: number;
  maxCandidates?: number;
}

export interface AprioriResult {
  frequentItemsets: FrequentItemset[];
  rules: AssociationRule[];
  stats: {
    numTransactions: number;
    numItems: number;
    passes: number;
    msElapsed: number;
    warnings?: string[];
  };
}

const ITEMSET_SEPARATOR = "\u0001";
const DISEASE_PREFIX = "DISEASE::";
const DEFAULT_MAX_LEN = 3;
const DEFAULT_MAX_CANDIDATES = 200_000;

export function diseaseItem(label: string) {
  return `${DISEASE_PREFIX}${label}`;
}

export function isDiseaseItem(item: string) {
  return item.startsWith(DISEASE_PREFIX);
}

export function displayItem(item: string) {
  return isDiseaseItem(item) ? item.slice(DISEASE_PREFIX.length) : item;
}

export function withDiseaseItems(transactions: Transaction[], labels: string[]) {
  return transactions.map((transaction, index) => {
    const label = labels[index];
    return label ? [...transaction, diseaseItem(label)] : [...transaction];
  });
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function normalizeItems(items: string[]) {
  return [...new Set(items.map((item) => item.trim()).filter(Boolean))].sort();
}

function itemsetKey(items: string[]) {
  return normalizeItems(items).join(ITEMSET_SEPARATOR);
}

function keyToItems(key: string) {
  return key ? key.split(ITEMSET_SEPARATOR) : [];
}

function isSubset(items: string[], transaction: Set<string>) {
  return items.every((item) => transaction.has(item));
}

function subsetKeys(items: string[], subsetSize: number) {
  const result: string[] = [];

  function visit(start: number, chosen: string[]) {
    if (chosen.length === subsetSize) {
      result.push(itemsetKey(chosen));
      return;
    }

    for (let index = start; index < items.length; index += 1) {
      chosen.push(items[index]);
      visit(index + 1, chosen);
      chosen.pop();
    }
  }

  visit(0, []);
  return result;
}

function allProperSubsetPairs(items: string[]) {
  const pairs: Array<{ antecedent: string[]; consequent: string[] }> = [];
  const totalMasks = 1 << items.length;

  for (let mask = 1; mask < totalMasks - 1; mask += 1) {
    const antecedent: string[] = [];
    const consequent: string[] = [];

    for (let index = 0; index < items.length; index += 1) {
      if ((mask & (1 << index)) > 0) {
        antecedent.push(items[index]);
      } else {
        consequent.push(items[index]);
      }
    }

    pairs.push({ antecedent, consequent });
  }

  return pairs;
}

function generateCandidates(previousLevel: FrequentItemset[], size: number) {
  const previousKeys = new Set(previousLevel.map((itemset) => itemsetKey(itemset.items)));
  const previousItems = previousLevel.map((itemset) => normalizeItems(itemset.items));
  const candidates = new Map<string, string[]>();

  for (let leftIndex = 0; leftIndex < previousItems.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < previousItems.length; rightIndex += 1) {
      const left = previousItems[leftIndex];
      const right = previousItems[rightIndex];
      const sharedPrefix = left.slice(0, size - 2).every((item, index) => item === right[index]);

      if (!sharedPrefix) {
        continue;
      }

      const candidate = normalizeItems([...left, ...right]);
      if (candidate.length !== size) {
        continue;
      }

      const allSubsetsFrequent = subsetKeys(candidate, size - 1).every((key) => previousKeys.has(key));
      if (allSubsetsFrequent) {
        candidates.set(itemsetKey(candidate), candidate);
      }
    }
  }

  return [...candidates.values()];
}

function countCandidates(candidates: string[][], transactionSets: Set<string>[]) {
  const counts = new Map<string, number>();
  const keyedCandidates = candidates.map((items) => ({ key: itemsetKey(items), items }));

  for (const { key } of keyedCandidates) {
    counts.set(key, 0);
  }

  for (const transaction of transactionSets) {
    for (const { key, items } of keyedCandidates) {
      if (isSubset(items, transaction)) {
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
  }

  return counts;
}

function toFrequentItemsets(counts: Map<string, number>, totalTransactions: number, minSupport: number) {
  return [...counts.entries()]
    .filter(([, count]) => count / totalTransactions >= minSupport)
    .map(([key, count]) => ({
      items: keyToItems(key),
      support: count / totalTransactions,
      count,
    }))
    .sort((left, right) => left.items.join().localeCompare(right.items.join()));
}

export function apriori(transactions: Transaction[], params: AprioriParams): AprioriResult {
  const startedAt = performance.now();
  const minSupport = clamp(params.minSupport, 0, 1);
  const minConfidence = clamp(params.minConfidence, 0, 1);
  const maxLen = Math.max(1, Math.floor(params.maxLen ?? DEFAULT_MAX_LEN));
  const maxCandidates = Math.max(1, Math.floor(params.maxCandidates ?? DEFAULT_MAX_CANDIDATES));
  const warnings: string[] = [];

  const normalizedTransactions = transactions.map(normalizeItems).filter((transaction) => transaction.length > 0);
  const transactionSets = normalizedTransactions.map((transaction) => new Set(transaction));
  const totalTransactions = normalizedTransactions.length;
  const allItems = new Set(normalizedTransactions.flat());

  if (totalTransactions === 0) {
    return {
      frequentItemsets: [],
      rules: [],
      stats: {
        numTransactions: 0,
        numItems: 0,
        passes: 0,
        msElapsed: performance.now() - startedAt,
      },
    };
  }

  const singletonCounts = new Map<string, number>();
  for (const transaction of normalizedTransactions) {
    for (const item of transaction) {
      singletonCounts.set(item, (singletonCounts.get(item) ?? 0) + 1);
    }
  }

  const frequentItemsets: FrequentItemset[] = [];
  const supportByKey = new Map<string, FrequentItemset>();
  let currentLevel = toFrequentItemsets(singletonCounts, totalTransactions, minSupport);
  let passes = 1;

  for (const itemset of currentLevel) {
    supportByKey.set(itemsetKey(itemset.items), itemset);
    frequentItemsets.push(itemset);
  }

  for (let size = 2; size <= maxLen && currentLevel.length > 0; size += 1) {
    const candidates = generateCandidates(currentLevel, size);

    if (candidates.length === 0) {
      break;
    }

    if (candidates.length > maxCandidates) {
      warnings.push(`Jumlah kandidat itemset ukuran ${size} mencapai ${candidates.length}; proses dihentikan untuk mencegah browser lambat.`);
      break;
    }

    const counts = countCandidates(candidates, transactionSets);
    currentLevel = toFrequentItemsets(counts, totalTransactions, minSupport);
    passes = size;

    for (const itemset of currentLevel) {
      supportByKey.set(itemsetKey(itemset.items), itemset);
      frequentItemsets.push(itemset);
    }
  }

  const rules: AssociationRule[] = [];

  for (const itemset of frequentItemsets) {
    if (itemset.items.length < 2) {
      continue;
    }

    for (const { antecedent, consequent } of allProperSubsetPairs(itemset.items)) {
      const antecedentSupport = supportByKey.get(itemsetKey(antecedent))?.support;
      const consequentSupport = supportByKey.get(itemsetKey(consequent))?.support;

      if (!antecedentSupport || !consequentSupport) {
        continue;
      }

      const confidence = itemset.support / antecedentSupport;
      if (confidence < minConfidence) {
        continue;
      }

      const lift = confidence / consequentSupport;
      const leverage = itemset.support - antecedentSupport * consequentSupport;
      const conviction = confidence >= 1 ? Number.POSITIVE_INFINITY : (1 - consequentSupport) / (1 - confidence);

      rules.push({
        antecedent,
        consequent,
        support: itemset.support,
        confidence,
        lift,
        leverage,
        conviction,
      });
    }
  }

  rules.sort(
    (left, right) =>
      right.lift - left.lift ||
      right.confidence - left.confidence ||
      right.support - left.support ||
      left.antecedent.join().localeCompare(right.antecedent.join()),
  );

  return {
    frequentItemsets,
    rules,
    stats: {
      numTransactions: totalTransactions,
      numItems: allItems.size,
      passes,
      msElapsed: performance.now() - startedAt,
      warnings: warnings.length > 0 ? warnings : undefined,
    },
  };
}
