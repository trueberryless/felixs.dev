import { describe, expect, test } from "vitest";

import { joinTerms, rankResults } from "../../src/lib/launcher";

const results = [
  {
    key: "npmx",
    rank: 0,
    terms: joinTerms(["npmx", "npm browser", "service"]),
  },
  {
    key: "zed",
    rank: 1,
    terms: joinTerms(["Zed", "Code editor", "Code editor", "app"]),
  },
  {
    key: "zen",
    rank: 2,
    terms: joinTerms(["Zen Browser", "Browser", "Browser", "app"]),
  },
  {
    key: "claude",
    rank: 3,
    terms: joinTerms(["Claude Code", "Coding agent", "AI coding agent", "app"]),
  },
];

describe("rankResults", () => {
  test("keeps the resting order without a query", () => {
    expect(rankResults(results, "  ")).toEqual([
      "npmx",
      "zed",
      "zen",
      "claude",
    ]);
  });

  test("ranks names first, then terms, then words, then anything that contains the query", () => {
    expect(rankResults(results, "ze")).toEqual(["zed", "zen"]);
    expect(rankResults(results, "browser")).toEqual(["zen", "npmx"]);
    expect(rankResults(results, "code")).toEqual(["zed", "claude"]);
    expect(rankResults(results, "ding")).toEqual(["claude"]);
  });

  test("matches regardless of case and finds nothing for unknown queries", () => {
    expect(rankResults(results, "CODE EDITOR")).toEqual(["zed"]);
    expect(rankResults(results, "kettle")).toEqual([]);
  });

  test("matches names that contain the term separator", () => {
    expect(
      rankResults([{ key: "ab", rank: 0, terms: joinTerms(["A|B"]) }], "a|b")
    ).toEqual(["ab"]);
  });
});
