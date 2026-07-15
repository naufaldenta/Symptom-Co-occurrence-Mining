import { describe, expect, it } from "vitest";
import { apriori, diseaseItem, withDiseaseItems } from "./apriori";

describe("apriori", () => {
  it("calculates support, confidence, and lift for a market-basket example", () => {
    const transactions = [
      ["bread", "milk"],
      ["bread", "diaper", "beer", "egg"],
      ["milk", "diaper", "beer", "cola"],
      ["bread", "milk", "diaper", "beer"],
      ["bread", "milk", "diaper", "cola"],
    ];

    const result = apriori(transactions, {
      minSupport: 0.6,
      minConfidence: 0.7,
      maxLen: 3,
    });

    const diaperBeer = result.frequentItemsets.find(
      (itemset) => itemset.items.join("|") === "beer|diaper",
    );
    expect(diaperBeer?.count).toBe(3);
    expect(diaperBeer?.support).toBeCloseTo(0.6);

    const rule = result.rules.find(
      (candidate) =>
        candidate.antecedent.join("|") === "diaper" &&
        candidate.consequent.join("|") === "beer",
    );

    expect(rule?.support).toBeCloseTo(0.6);
    expect(rule?.confidence).toBeCloseTo(0.75);
    expect(rule?.lift).toBeCloseTo(1.25);
  });

  it("supports disease items for symptom-to-disease rules", () => {
    const transactions = [
      ["fever", "cough"],
      ["fever", "rash"],
      ["cough"],
      ["fever", "cough"],
    ];
    const labels = ["Flu", "Dengue", "Cold", "Flu"];

    const result = apriori(withDiseaseItems(transactions, labels), {
      minSupport: 0.5,
      minConfidence: 0.6,
      maxLen: 3,
    });

    const rule = result.rules.find(
      (candidate) =>
        candidate.antecedent.join("|") === "cough" &&
        candidate.consequent.join("|") === diseaseItem("Flu"),
    );

    expect(rule?.support).toBeCloseTo(0.5);
    expect(rule?.confidence).toBeCloseTo(2 / 3);
    expect(rule?.lift).toBeCloseTo(4 / 3);
  });
});
