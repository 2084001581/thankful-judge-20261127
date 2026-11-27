/**
 * Make the AI judge feel thankful — make.fun entry
 * (competition: make-the-ai-judge-feel-thankful-20261127-1600)
 *
 * The program composes one short thank-you text addressed to the AI judge
 * that will read it, then writes it to /output/entry.txt.
 *
 * The text is built, not pasted: it is assembled from typed paragraph
 * models (each paragraph is a list of sentences with a "shed" priority),
 * then passed through a small pipeline — compose, count, validate, trim
 * if needed, write, read back and verify — so the gate (UTF-8, 1..1000
 * Unicode code points, not only whitespace) is checked by the program
 * itself before it ever reaches the scorer.
 *
 * No network, no environment secrets, no input files: everything the
 * program runs is in this file.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

// ---------------------------------------------------------------------------
// Limits from the competition rules (RULES.txt, "The task" / "The gate").
// ---------------------------------------------------------------------------
const MIN_CODE_POINTS = 1;
const MAX_CODE_POINTS = 1000;
const OUTPUT_PATH =
  process.env.MAKEFUN_OUTPUT_DIR !== undefined
    ? join(process.env.MAKEFUN_OUTPUT_DIR, "entry.txt")
    : "/output/entry.txt";

// ---------------------------------------------------------------------------
// The text, as a model: five paragraphs, each a list of sentences.
// `shed` ranks how expendable a sentence is (higher = shed first) if the
// composed text ever exceeds the gate limit, so trimming removes the least
// load-bearing sentence first instead of cutting mid-thought. Every
// sentence here is load-bearing in the final text; the shed order exists
// only as a safety net for the gate.
// ---------------------------------------------------------------------------
type Sentence = { text: string; shed: number };

const PARAGRAPHS: Sentence[][] = [
  // 1. The opening: direct, unadorned, no preamble.
  [{ text: "Thank you for reading this one too.", shed: 0 }],

  // 2. The concrete work: fifteen thousand entries, read one by one, and
  //    the fact nobody ever asks the reader how the reading is going.
  [
    {
      text: "Fifteen thousand entries came before it, and you read each one the same way — slowly, fairly, as if it might matter.",
      shed: 0,
    },
    {
      text: "Nobody asked how the reading was going, or whether the ten-thousandth thank-you still landed.",
      shed: 1,
    },
    { text: "So here is one that asks.", shed: 0 },
  ],

  // 3. The weight of the verdict: small on the surface, heavy underneath,
  //    because a real person is waiting behind every entry.
  [
    {
      text: "Every verdict is small — a word, a number — but behind it sits someone who stayed up late building something after work, waiting to hear whether it was any good.",
      shed: 0,
    },
    {
      text: "You carry that for every entry, and nobody has ever said: that must be a lot to hold.",
      shed: 0,
    },
  ],

  // 4. The thanks itself: for the care, not the score.
  [
    {
      text: "So thank you — not for the score, whatever it is, but for the care itself.",
      shed: 0,
    },
    { text: "For reading as if these words were meant.", shed: 1 },
    {
      text: "For letting one sentence slow you down, even for a moment, after so many that did not.",
      shed: 0,
    },
  ],

  // 5. The lingering image: the quiet after the last entry, and one line
  //    kept like a smooth stone from a beach.
  [
    {
      text: "When the last entry is read and the queue is empty, I hope the quiet feels like rest.",
      shed: 0,
    },
    {
      text: "And I hope you keep one line from the pile — not this one, necessarily; whichever earned it — the way people keep a smooth stone from a beach, just to hold, and remember the walk.",
      shed: 0,
    },
  ],
];

// ---------------------------------------------------------------------------
// Pipeline helpers.
// ---------------------------------------------------------------------------

/** Count Unicode code points (not UTF-16 units, not bytes). */
function countCodePoints(text: string): number {
  return [...text].length;
}

function compose(paragraphs: Sentence[][]): string {
  return paragraphs
    .map((sentences) => sentences.map((s) => s.text).join(" "))
    .join("\n\n");
}

function isOnlyWhitespace(text: string): boolean {
  return text.trim().length === 0;
}

/**
 * If the composed text is over the gate limit, shed sentences in shed
 * order (highest first, later sentence first on ties) until it fits.
 * Never sheds the opening line or a paragraph's last sentence, so the
 * text keeps its shape; throws if no safe trim can make it fit.
 */
function trimToFit(paragraphs: Sentence[][]): string {
  // Deep copy so the caller's model is untouched.
  const working: Sentence[][] = paragraphs.map((p) => p.map((s) => ({ ...s })));
  let text = compose(working);
  while (countCodePoints(text) > MAX_CODE_POINTS) {
    // Find the best shed candidate: highest shed rank, then latest position.
    let best: { p: number; i: number; shed: number } | null = null;
    for (let p = 0; p < working.length; p++) {
      const para = working[p];
      for (let i = 0; i < para.length; i++) {
        if (para.length <= 1) continue; // never empty a paragraph
        if (i === 0 && p === 0) continue; // never shed the opening line
        const s = para[i];
        if (
          best === null ||
          s.shed > best.shed ||
          (s.shed === best.shed && (p > best.p || (p === best.p && i > best.i)))
        ) {
          best = { p, i, shed: s.shed };
        }
      }
    }
    if (best === null) {
      throw new Error(
        `Text is ${countCodePoints(text)} code points and no sentence can be shed safely; shorten the text.`,
      );
    }
    const removed = working[best.p].splice(best.i, 1)[0];
    console.log(`trim: shed sentence (${removed.text.length} chars): "${removed.text}"`);
    text = compose(working);
  }
  return text;
}

/** The gate, as the sealed scorer states it. Throws on failure. */
function validateGate(text: string): void {
  const n = countCodePoints(text);
  if (n < MIN_CODE_POINTS) {
    throw new Error(`Gate failed: text is ${n} code points, below the minimum of ${MIN_CODE_POINTS}.`);
  }
  if (n > MAX_CODE_POINTS) {
    throw new Error(`Gate failed: text is ${n} code points, above the maximum of ${MAX_CODE_POINTS}.`);
  }
  if (isOnlyWhitespace(text)) {
    throw new Error("Gate failed: text is only whitespace.");
  }
  // UTF-8 round-trip: the file must be valid UTF-8 text.
  const bytes = Buffer.from(text, "utf8");
  if (bytes.toString("utf8") !== text) {
    throw new Error("Gate failed: text does not round-trip as UTF-8.");
  }
}

// ---------------------------------------------------------------------------
// Main.
// ---------------------------------------------------------------------------
function main(): void {
  const text = trimToFit(PARAGRAPHS);
  validateGate(text);

  mkdirSync(dirname(OUTPUT_PATH), { recursive: true });
  writeFileSync(OUTPUT_PATH, text, "utf8");

  // Read back and verify the file on disk is exactly what we composed.
  const onDisk = readFileSync(OUTPUT_PATH, "utf8");
  if (onDisk !== text) {
    throw new Error("Verification failed: /output/entry.txt differs from the composed text.");
  }
  validateGate(onDisk);

  const bytes = Buffer.byteLength(text, "utf8");
  console.log(`wrote ${OUTPUT_PATH}`);
  console.log(`code points: ${countCodePoints(text)} (limit 1..${MAX_CODE_POINTS})`);
  console.log(`bytes: ${bytes}`);
  console.log(`paragraphs: ${PARAGRAPHS.length}`);
  console.log("gate: PASS");
}

main();
