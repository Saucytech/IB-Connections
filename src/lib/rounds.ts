import fallbackRounds from "@/data/rounds.json";

export type Difficulty = "Yellow" | "Green" | "Blue" | "Purple";

export type Group = {
  difficulty: Difficulty;
  title: string;
  terms: string[];
  rationale: string;
};

export type Round = {
  title: string;
  subtitle: string;
  groups: Group[];
};

const difficulties: Difficulty[] = ["Yellow", "Green", "Blue", "Purple"];

export const defaultRounds = fallbackRounds as Round[];
export const difficultyOrder = difficulties;

export function createBlankRound(index: number): Round {
  return {
    title: `New Round ${index}`,
    subtitle: "",
    groups: difficulties.map((difficulty) => ({
      difficulty,
      title: `${difficulty} Group`,
      terms: ["", "", "", ""],
      rationale: "",
    })),
  };
}

export function sanitizeRounds(input: unknown): Round[] {
  if (!Array.isArray(input)) {
    throw new Error("Rounds must be an array.");
  }

  return input.map((round, roundIndex) => {
    if (!round || typeof round !== "object") {
      throw new Error(`Round ${roundIndex + 1} is invalid.`);
    }

    const source = round as Partial<Round>;
    const groups = Array.isArray(source.groups) ? source.groups : [];

    if (groups.length !== 4) {
      throw new Error(`Round ${roundIndex + 1} must have exactly four groups.`);
    }

    return {
      title: cleanText(source.title),
      subtitle: cleanText(source.subtitle),
      groups: groups.map((group, groupIndex) => {
        if (!group || typeof group !== "object") {
          throw new Error(`Round ${roundIndex + 1}, group ${groupIndex + 1} is invalid.`);
        }

        const groupSource = group as Partial<Group>;
        const terms = Array.isArray(groupSource.terms) ? groupSource.terms : [];

        if (terms.length !== 4) {
          throw new Error(
            `Round ${roundIndex + 1}, group ${groupIndex + 1} must have exactly four terms.`,
          );
        }

        const difficulty = difficulties.includes(groupSource.difficulty as Difficulty)
          ? (groupSource.difficulty as Difficulty)
          : difficulties[groupIndex];

        return {
          difficulty,
          title: cleanText(groupSource.title),
          terms: terms.map((term) => cleanText(term)),
          rationale: cleanText(groupSource.rationale),
        };
      }),
    };
  });
}

function cleanText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}
