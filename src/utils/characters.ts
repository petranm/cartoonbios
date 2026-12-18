import { CartoonItem, CharacterId, StudioId } from '../types/cartoon';

export interface CharacterRule {
  id: CharacterId;
  pattern: RegExp;
  studioFallback?: StudioId;
  protagonistAnimalWords: string[];
}

export const CHARACTER_RULES: CharacterRule[] = [
  {
    id: 'bugs_bunny',
    pattern: /\b(bugs bunny|bugs\s*&\s*daffy|bugs and daffy)\b/i,
    protagonistAnimalWords: ['rabbit', 'rabbits', 'bunny', 'bunnies', 'hare', 'konijn'],
  },
  {
    id: 'daffy_duck',
    pattern: /\b(daffy duck|duck dodgers|bugs\s*&\s*daffy|bugs and daffy)\b/i,
    protagonistAnimalWords: ['duck', 'ducks', 'eend'],
  },
  {
    id: 'porky_pig',
    pattern: /\b(porky pig|porky'?s|petunia pig)\b/i,
    protagonistAnimalWords: ['pig', 'pigs', 'varken'],
  },
  {
    id: 'road_runner',
    pattern: /\b(road ?runner|wile e\.?\s*coyote|correcaminos)\b/i,
    protagonistAnimalWords: ['coyote', 'bird', 'birds', 'vogel', 'roadrunner'],
  },
  {
    id: 'tweety_sylvester',
    pattern: /\b(tweety|sylvester)\b/i,
    protagonistAnimalWords: ['bird', 'birds', 'canary', 'vogel', 'cat', 'cats', 'kat', 'kitty'],
  },
  {
    id: 'mickey_mouse',
    pattern: /\b(mickey mouse|minnie mouse|steamboat willie|celebrating mickey|mickey'?s)\b/i,
    protagonistAnimalWords: ['mouse', 'mice', 'muis'],
  },
  {
    id: 'donald_duck',
    pattern: /\b(donald duck|daisy duck|huey.*dewey|kwik.*kwek)\b/i,
    protagonistAnimalWords: ['duck', 'ducks', 'eend'],
  },
  {
    id: 'goofy',
    pattern: /\b(goofy|dippy dawg)\b/i,
    protagonistAnimalWords: ['dog', 'dogs', 'hond', 'dawg'],
  },
  {
    id: 'dagobert_duck',
    pattern: /\b(dagobert|scrooge mcduck|ducktales|duck tales)\b/i,
    protagonistAnimalWords: ['duck', 'ducks', 'eend'],
  },
  {
    id: 'popeye',
    pattern: /\b(popeye|olive oyl|bluto|wimpy)\b/i,
    protagonistAnimalWords: [],
  },
  {
    id: 'betty_boop',
    pattern: /\b(betty boop|koko the clown|bimbo|grampy)\b/i,
    protagonistAnimalWords: [],
  },
  {
    id: 'superman',
    pattern: /\b(superman|clark kent|lois lane)\b/i,
    protagonistAnimalWords: [],
  },
  {
    id: 'snoopy',
    pattern: /\b(snoopy|charlie brown|woodstock|linus|lucy van pelt|peanuts)\b/i,
    studioFallback: 'peanuts',
    protagonistAnimalWords: ['dog', 'dogs', 'hond', 'beagle', 'puppy', 'bird', 'birds', 'vogel'],
  },
  {
    id: 'pink_panther',
    pattern:
      /\b(pink panth?er|roze panter|pantera (cor de )?rosa|panth[eè]re rose|pink phink|ant and the aardvark)\b/i,
    studioFallback: 'pink_panther',
    protagonistAnimalWords: ['panther', 'panter', 'aardvark', 'ant'],
  },
  {
    id: 'tom_jerry',
    pattern:
      /\b(tom\s*(and|&|en|y)?\s*jerry|spike\s*(and|&)\s*tyke|tuffy|nibbles)\b/i,
    studioFallback: 'tom_jerry',
    protagonistAnimalWords: ['cat', 'cats', 'kat', 'kitty', 'kitten', 'mouse', 'mice', 'muis', 'dog', 'dogs', 'hond', 'bulldog'],
  },
  {
    id: 'flintstones',
    pattern:
      /\b(flintstones?|flinstones?|fred flintstone|barney rubble|wilma flintstone|betty rubble|pebbles|bamm[- ]?bamm|the rubbles)\b/i,
    studioFallback: 'flintstones',
    protagonistAnimalWords: ['dino', 'dinosaur', 'dinosaurus'],
  },
];

// Additional animal-protagonist franchises whose species shouldn't auto-tag "Dieren"
const EXTRA_PROTAGONIST_STRIP_PATTERNS: Array<{
  detect: RegExp;
  stripWords: string[];
}> = [
  { detect: /\b(oswald the lucky rabbit|roger rabbit)\b/i, stripWords: ['rabbit', 'rabbits', 'bunny', 'hare', 'konijn'] },
  { detect: /\b(pluto|droopy|huckleberry hound|scooby[- ]?doo|underdog|deputy dawg)\b/i, stripWords: ['dog', 'dogs', 'hond', 'hound', 'puppy'] },
  { detect: /\b(chip\s*['’]?n['’]?\s*dale|chip and dale|chip n dale)\b/i, stripWords: ['chipmunk', 'squirrel', 'eekhoorn'] },
  { detect: /\b(foghorn leghorn)\b/i, stripWords: ['rooster', 'chicken', 'haan', 'kip', 'hen'] },
  { detect: /\b(pepe le pew)\b/i, stripWords: ['skunk', 'cat', 'kat'] },
  { detect: /\b(speedy gonzales|mighty mouse)\b/i, stripWords: ['mouse', 'mice', 'muis'] },
  { detect: /\b(felix the cat|top cat|garfield|heathcliff|tom cat)\b/i, stripWords: ['cat', 'cats', 'kat'] },
  { detect: /\b(woody woodpecker)\b/i, stripWords: ['woodpecker', 'bird', 'vogel'] },
  { detect: /\b(yogi bear|barney bear|winnie the pooh|pooh)\b/i, stripWords: ['bear', 'bears', 'beer'] },
  { detect: /\b(tasmanian devil|taz)\b/i, stripWords: ['devil'] },
  { detect: /\b(goofy gophers|mac and tosh)\b/i, stripWords: ['gopher', 'gophers'] },
  { detect: /\b(sniffles)\b/i, stripWords: ['mouse', 'mice', 'muis'] },
  { detect: /\b(heckle and jeckle)\b/i, stripWords: ['bird', 'birds', 'magpie'] },
  { detect: /\b(darkwing duck|quack pack|mighty ducks)\b/i, stripWords: ['duck', 'ducks', 'eend'] },
  { detect: /\b(gummi bears|tale ?spin)\b/i, stripWords: ['bear', 'bears', 'beer'] },
  { detect: /\b(rescue rangers)\b/i, stripWords: ['chipmunk', 'mouse', 'mice'] },
  { detect: /\b(pinky and the brain)\b/i, stripWords: ['mouse', 'mice', 'muis'] },
  { detect: /\b(batman)\b/i, stripWords: ['bat'] },
];

export function detectCharacters(
  title: string,
  description = '',
  studio?: StudioId
): CharacterId[] {
  const haystack = `${title} ${description}`;
  const found: CharacterId[] = [];

  for (const rule of CHARACTER_RULES) {
    if (
      rule.pattern.test(haystack) ||
      (studio && rule.studioFallback && rule.studioFallback === studio)
    ) {
      found.push(rule.id);
    }
  }

  return found;
}

export function cartoonHasCharacter(
  cartoon: CartoonItem,
  character: CharacterId
): boolean {
  const rule = CHARACTER_RULES.find((r) => r.id === character);
  if (!rule) return false;
  if (rule.studioFallback && cartoon.studio === rule.studioFallback) {
    return true;
  }
  return rule.pattern.test(`${cartoon.title} ${cartoon.description}`);
}

/**
 * Removes main cartoon protagonist names and their protagonist species words
 * before evaluating whether a cartoon belongs to the "Dieren" theme category.
 */
export function buildNonProtagonistAnimalHaystack(
  title: string,
  description = '',
  studio?: StudioId
): string {
  let text = `${title} ${description}`.toLowerCase();
  const wordsToStrip = new Set<string>();

  for (const rule of CHARACTER_RULES) {
    const matched =
      rule.pattern.test(text) ||
      (studio && rule.studioFallback && rule.studioFallback === studio);
    if (matched) {
      text = text.replace(new RegExp(rule.pattern.source, 'gi'), ' ');
      for (const word of rule.protagonistAnimalWords) {
        wordsToStrip.add(word);
      }
    }
  }

  for (const extra of EXTRA_PROTAGONIST_STRIP_PATTERNS) {
    if (extra.detect.test(text)) {
      text = text.replace(new RegExp(extra.detect.source, 'gi'), ' ');
      for (const word of extra.stripWords) {
        wordsToStrip.add(word);
      }
    }
  }

  // Also strip generic "cat and mouse" descriptors when Tom & Jerry or Tweety & Sylvester are present
  text = text.replace(/\bcat\s*(and|&)\s*mouse\b/gi, ' ');
  text = text.replace(/\bmickey\s*mouse\s*club\b/gi, ' ');
  text = text.replace(/\bdisney\s*duck\b/gi, ' ');

  for (const word of wordsToStrip) {
    text = text.replace(new RegExp(`\\b${word}\\b`, 'gi'), ' ');
  }

  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Normalizes user search text so common Dutch/English spelling variants
 * (e.g., "Flinstones" -> "Flintstones", "Pink Panter" -> "Pink Panther",
 * "Tom en Jerry" -> "Tom and Jerry") match seamlessly.
 */
export function normalizeSearchVariant(input: string): string {
  return input
    .toLowerCase()
    .replace(/\bflinstone(s?)\b/g, 'flintstone$1')
    .replace(/\bpink\s+panter\b/g, 'pink panther')
    .replace(/\broze\s+panter\b/g, 'pink panther')
    .replace(/\btom\s+(?:en|&|y)\s+jerry\b/g, 'tom and jerry')
    .replace(/\boom\s+dagobert\b/g, 'dagobert')
    .replace(/\s+/g, ' ')
    .trim();
}
