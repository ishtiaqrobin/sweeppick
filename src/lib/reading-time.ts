const WORDS_PER_MINUTE = 225;

export function countWords(plainText: string): number {
  const cleaned = plainText.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export function calculateReadingTimeMin(wordCount: number): number {
  if (wordCount <= 0) return 1;
  return Math.max(1, Math.ceil(wordCount / WORDS_PER_MINUTE));
}

