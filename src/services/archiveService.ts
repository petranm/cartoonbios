import { RawCartoonEntry, StudioId } from '../types/cartoon';

interface ArchiveDoc {
  identifier?: string;
  title?: string | string[];
  description?: string | string[];
  format?: string | string[];
  collection?: string | string[];
  'access-restricted-item'?: string | boolean;
}

interface ArchiveResponse {
  response?: {
    docs?: ArchiveDoc[];
  };
}

const RESTRICTED_QUERY_EXCLUSION =
  'NOT access-restricted-item:true NOT collection:(inlibrary OR printdisabled OR tvarchive)';

const STUDIO_QUERIES: Array<{ studio: StudioId; query: string; rows: number }> = [
  // Warner Bros. Animation: series & belangrijkste karakters
  {
    studio: 'warner',
    rows: 90,
    query: `(title:("Looney Tunes" OR "Merrie Melodies") OR subject:("Looney Tunes" OR "Merrie Melodies")) AND mediatype:movies ${RESTRICTED_QUERY_EXCLUSION} NOT title:(Broadcast OR Commercials OR Longplay)`,
  },
  {
    studio: 'warner',
    rows: 90,
    query: `title:("Bugs Bunny" OR "Daffy Duck" OR "Porky Pig" OR "Elmer Fudd" OR "Yosemite Sam") AND mediatype:movies ${RESTRICTED_QUERY_EXCLUSION} NOT title:(Broadcast OR Commercials OR Longplay)`,
  },
  {
    studio: 'warner',
    rows: 80,
    query: `title:("Tweety" OR "Sylvester" OR "Foghorn Leghorn" OR "Speedy Gonzales" OR "Marvin the Martian" OR "Tasmanian Devil" OR "Pepe Le Pew") AND mediatype:movies ${RESTRICTED_QUERY_EXCLUSION} NOT title:(Broadcast OR Commercials OR Longplay)`,
  },
  {
    studio: 'warner',
    rows: 80,
    query: `(title:("Road Runner" OR "Wile E. Coyote" OR "Wile E Coyote") OR subject:("Road Runner" OR "Wile E. Coyote")) AND mediatype:movies ${RESTRICTED_QUERY_EXCLUSION} NOT title:(Broadcast OR Commercials OR Longplay)`,
  },
  {
    studio: 'warner',
    rows: 70,
    query: `title:("Private Snafu" OR "Bosko" OR "Sniffles" OR "Duck Dodgers" OR "Wabbit" OR "Animaniacs" OR "Pinky and the Brain" OR "Tiny Toon" OR "Batman The Animated Series" OR "Freakazoid") AND mediatype:movies ${RESTRICTED_QUERY_EXCLUSION} NOT title:(Broadcast OR Commercials OR Longplay)`,
  },
  // Gecureerde Internet Archive multi-aflevering collecties & video-uploads die per ongeluk onder mediatype:texts staan
  {
    studio: 'warner',
    rows: 40,
    query: `(identifier:("s-01-e-05.-the-booze-hangs-high-bosko-4-hd" OR "merrie-melodies-philip-l-oro-prints" OR "the-looney-tunes-show-season-2-of-2-mkv") OR (title:("Looney Tunes" OR "Merrie Melodies" OR "Bugs Bunny" OR "Road Runner") AND mediatype:texts AND format:("MPEG4" OR "h.264"))) ${RESTRICTED_QUERY_EXCLUSION} NOT title:(Broadcast OR Commercials OR Longplay)`,
  },

  // Fleischer Studios: Betty Boop, Popeye, Superman, Color Classics & co
  {
    studio: 'fleischer',
    rows: 90,
    query: `(title:("Betty Boop" OR "Koko the Clown" OR "Bimbo" OR "Out of the Inkwell" OR "Grampy" OR "Talkartoons" OR "Inkwell Imps") OR subject:("Betty Boop")) AND mediatype:movies ${RESTRICTED_QUERY_EXCLUSION}`,
  },
  {
    studio: 'fleischer',
    rows: 100,
    query: `(title:("Popeye" OR "Popeye the Sailor" OR "Olive Oyl" OR "Bluto" OR "Wimpy") OR subject:("Popeye" OR "Popeye the Sailor")) AND mediatype:movies ${RESTRICTED_QUERY_EXCLUSION} NOT title:(Broadcast OR Commercials OR Longplay)`,
  },
  {
    studio: 'fleischer',
    rows: 90,
    query: `(title:(("Superman" AND ("1941" OR "1942" OR "1943" OR "Fleischer" OR "Mad Scientist" OR "Mechanical Monsters" OR "Billion Dollar" OR "Arctic Giant" OR "Bulleteers" OR "Magnetic Telescope" OR "Electric Earthquake" OR "Volcano" OR "Terror on the Midway" OR "Japoteurs" OR "Showdown" OR "Eleventh Hour" OR "Destruction" OR "Mummy Strikes" OR "Jungle Drums" OR "Underground World" OR "Secret Agent")) OR "Color Classics" OR "Screen Songs" OR "Gullivers Travels" OR "Hoppity Goes to Town" OR "Gabby" OR "Stone Age") OR subject:("Fleischer Studios" OR "Max Fleischer")) AND mediatype:movies ${RESTRICTED_QUERY_EXCLUSION}`,
  },

  // Disney: Mickey Mouse, Donald Duck, Goofy, Dagobert Duck / DuckTales, Walt Disney klassiekers
  {
    studio: 'disney',
    rows: 95,
    query: `(title:("Mickey Mouse" OR "Minnie Mouse" OR "Steamboat Willie" OR "Oswald the Lucky Rabbit" OR "Alice Comedies") OR subject:("Mickey Mouse")) AND mediatype:movies ${RESTRICTED_QUERY_EXCLUSION} NOT title:(News OR Longplay OR Broadcast OR Commercials)`,
  },
  {
    studio: 'disney',
    rows: 95,
    query: `(title:("Donald Duck" OR "Daisy Duck" OR "Huey Dewey" OR "Kwik Kwek") OR subject:("Donald Duck")) AND mediatype:movies ${RESTRICTED_QUERY_EXCLUSION} NOT title:(News OR Longplay OR Broadcast OR Commercials)`,
  },
  {
    studio: 'disney',
    rows: 85,
    query: `(title:("Dagobert Duck" OR "Oom Dagobert" OR "Scrooge McDuck" OR "DuckTales" OR "Duck Tales") OR subject:("Dagobert Duck" OR "Scrooge McDuck" OR "DuckTales")) AND mediatype:movies ${RESTRICTED_QUERY_EXCLUSION} NOT title:(News OR Longplay OR Broadcast OR Commercials)`,
  },
  {
    studio: 'disney',
    rows: 90,
    query: `(title:(("Goofy" AND ("Disney" OR "Cartoon" OR "How to" OR "Goofy's" OR "Shorts" OR "Collection" OR "193" OR "194" OR "195" OR "196" OR "Sports" OR "Glider" OR "Troop")) OR ("Walt Disney" AND ("Cartoon" OR "Cartoons" OR "Shorts" OR "Animated" OR "Classic" OR "Collection" OR "Treasures" OR "Theatrical")) OR "Disney Animated Shorts") OR subject:("Goofy" AND "Disney")) AND mediatype:movies ${RESTRICTED_QUERY_EXCLUSION} NOT title:(News OR Longplay OR Broadcast OR Commercials)`,
  },
  {
    studio: 'disney',
    rows: 90,
    query: `(title:("Silly Symphonies" OR "Silly Symphony" OR "Three Little Pigs" OR "Skeleton Dance" OR "Flowers and Trees" OR "Ferdinand the Bull" OR "Chip n Dale" OR "Chip and Dale" OR ("Pluto" AND "Disney")) OR subject:("Silly Symphonies" OR "Walt Disney")) AND mediatype:movies ${RESTRICTED_QUERY_EXCLUSION} NOT title:(News OR Longplay OR Broadcast OR Commercials)`,
  },

  // Snoopy & Peanuts: Charlie Brown specials, Snoopy Show, Woodstock, Linus
  {
    studio: 'peanuts',
    rows: 85,
    query: `(title:("Snoopy" OR "Charlie Brown" OR ("Peanuts" AND ("Cartoon" OR "Special" OR "Christmas" OR "Pumpkin" OR "Thanksgiving" OR "Collection" OR "Show" OR "Movie" OR "Schulz" OR "Mendelson"))) OR subject:("Charlie Brown" OR "Snoopy" OR "Peanuts")) AND mediatype:movies ${RESTRICTED_QUERY_EXCLUSION} NOT title:(Apollo OR Speedmaster OR Omega OR Broadcast OR Commercials OR Longplay OR News)`,
  },
  {
    studio: 'peanuts',
    rows: 30,
    query: `title:("Snoopy" OR "Charlie Brown") AND mediatype:texts AND format:("MPEG4" OR "h.264") ${RESTRICTED_QUERY_EXCLUSION} NOT title:(Apollo OR Speedmaster OR Broadcast OR Commercials OR Longplay)`,
  },

  // The Pink Panther / Pink Panter / Roze Panter & DePatie-Freleng cartoons (exclusief live-action speelfilms)
  {
    studio: 'pink_panther',
    rows: 90,
    query: `(title:(("Pink Panther" AND ("Cartoon" OR "Cartoons" OR "Show" OR "Pals" OR "Collection" OR "Episodes" OR "Animated" OR "Pink Phink" OR "DePatie" OR "Freleng" OR "Classic" OR "Complete" OR "Volume" OR "Season" OR "Anthology" OR "Shorts" OR "Christmas" OR "Sons" OR "Panther")) OR "Pink Panter" OR "Roze Panter" OR "De Roze Panter" OR "DePatie-Freleng" OR "Ant and the Aardvark" OR "The Pink Phink") OR subject:("Pink Panther" AND ("cartoon" OR "cartoons" OR "animation" OR "DePatie-Freleng"))) AND mediatype:movies ${RESTRICTED_QUERY_EXCLUSION} NOT title:("Strikes Again" OR "Shot in the Dark" OR "Return of the Pink Panther" OR "Revenge of the Pink Panther" OR "Trail of the Pink Panther" OR "Curse of the Pink Panther" OR "Son of the Pink Panther" OR "Peter Sellers" OR "Steve Martin" OR "1963" OR "1975" OR "1976" OR "2006" OR "2009" OR Panzer OR Broadcast OR Commercials OR Longplay)`,
  },
  {
    studio: 'pink_panther',
    rows: 30,
    query: `title:("Pink Panther" OR "Pink Panter" OR "Roze Panter" OR "DePatie-Freleng") AND mediatype:texts AND format:("MPEG4" OR "h.264") ${RESTRICTED_QUERY_EXCLUSION} NOT title:("Strikes Again" OR "Shot in the Dark" OR "Peter Sellers" OR "Steve Martin" OR Panzer OR Broadcast OR Commercials OR Longplay)`,
  },

  // Tom & Jerry (incl. Spike & Tyke, Nibbles, Tuffy)
  {
    studio: 'tom_jerry',
    rows: 100,
    query: `(title:("Tom and Jerry" OR "Tom & Jerry" OR "Tom en Jerry" OR "Tom y Jerry" OR "Tom Jerry" OR "Spike and Tyke") OR subject:("Tom and Jerry")) AND mediatype:movies ${RESTRICTED_QUERY_EXCLUSION} NOT title:(Broadcast OR Commercials OR Longplay OR Gameplay OR Soundtrack)`,
  },
  {
    studio: 'tom_jerry',
    rows: 30,
    query: `title:("Tom and Jerry" OR "Tom & Jerry") AND mediatype:texts AND format:("MPEG4" OR "h.264") ${RESTRICTED_QUERY_EXCLUSION} NOT title:(Broadcast OR Commercials OR Longplay)`,
  },

  // The Flintstones / Flinstones (incl. Fred Flintstone, Barney Rubble, Wilma, Betty, Pebbles, Bamm-Bamm, Dino)
  {
    studio: 'flintstones',
    rows: 95,
    query: `(title:("Flintstones" OR "Flinstones" OR "Flintstone" OR "Fred Flintstone" OR "Barney Rubble" OR "Wilma Flintstone" OR "Betty Rubble" OR "Bamm-Bamm" OR "The Rubbles") OR subject:("Flintstones" OR "The Flintstones")) AND mediatype:movies ${RESTRICTED_QUERY_EXCLUSION} NOT title:(Winston OR Cigarette OR Commercial OR Commercials OR Broadcast OR Longplay OR Tobacco OR "DVD Transfer" OR "How Many Have you Seen")`,
  },
  {
    studio: 'flintstones',
    rows: 30,
    query: `title:("Flintstones" OR "Flinstones" OR "Fred Flintstone" OR "Barney Rubble") AND mediatype:texts AND format:("MPEG4" OR "h.264") ${RESTRICTED_QUERY_EXCLUSION} NOT title:(Winston OR Cigarette OR Commercial OR Commercials OR Broadcast OR Longplay)`,
  },

  // Uit Het Vrije Filmhuis: Internet Archive Classic Animation & Cartoons + Prelinger Archives animatieklassiekers
  {
    studio: 'klassiek',
    rows: 100,
    query: `collection:(animationandcartoons) AND (title:("Felix the Cat" OR "Woody Woodpecker" OR "Mighty Mouse" OR "Gertie" OR "Casper" OR "Little Lulu" OR "Dover Boys" OR "Heckle and Jeckle" OR "Droopy" OR "Oswald" OR "Krazy Kat" OR "Aesop") OR subject:(cartoon OR "classic cartoons")) AND mediatype:movies ${RESTRICTED_QUERY_EXCLUSION} NOT title:(Broadcast OR Commercials OR Longplay OR Gameplay OR Trailer)`,
  },
  {
    studio: 'klassiek',
    rows: 50,
    query: `collection:(prelinger) AND (subject:(cartoon OR animation OR "animated cartoon") OR title:(cartoon OR animated OR "Spring Fever" OR "Duck and Cover" OR "Ride for Cinderella" OR "A is for Atom")) AND mediatype:movies ${RESTRICTED_QUERY_EXCLUSION} NOT title:(Broadcast OR Commercials OR Longplay)`,
  },
];

const JUNK_TITLE_PATTERN =
  /\b(soundtrack only|audiobook|pdf|morning news|longplay|gamevideoarchive|recorded vhs|vhs tape|vhs opening|vhs promos|tv promos|closing to|opening and closing|commercial collection|commercials only|winston|cigarette|commecial|tobacco|dvd transfer|television recordings|dvr recording|how many have you seen|podcast|apollo 10|lunar module|speedmaster|strikes again|shot in the dark|return of the pink panther|revenge of the pink panther|trail of the pink panther|curse of the pink panther|son of the pink panther|peter sellers|steve martin|jet li|kiss of the dragon|barbie and the rockers|walt disney world|dream street|saxophone cover|piano cover|rosaroten panzer|theme song|tv intro|cbs promo|disney 100 promo|promotion video|trailer)\b/i;

const PLAYABLE_VIDEO_FORMAT_PATTERN = /(mp4|h\.264|mpeg4)/i;

const BLOCKED_COLLECTIONS = new Set([
  'inlibrary',
  'printdisabled',
  'tv',
  'tvarchive',
]);

function normalizeField(val: string | string[] | undefined): string {
  if (!val) return '';
  if (Array.isArray(val)) return val.join(' ');
  return val;
}

function toArray(val: string | string[] | undefined): string[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

export async function fetchArchiveCartoons(): Promise<{
  items: RawCartoonEntry[];
  errors: string[];
}> {
  const items: RawCartoonEntry[] = [];
  const errors: string[] = [];

  await Promise.all(
    STUDIO_QUERIES.map(async ({ studio, query, rows }) => {
      try {
        const params = new URLSearchParams({
          q: query,
          output: 'json',
          rows: String(rows),
          page: '1',
          'sort[]': 'downloads desc',
        });
        params.append('fl[]', 'identifier');
        params.append('fl[]', 'title');
        params.append('fl[]', 'description');
        params.append('fl[]', 'format');
        params.append('fl[]', 'collection');
        params.append('fl[]', 'access-restricted-item');

        const url = `https://archive.org/advancedsearch.php?${params.toString()}`;
        const response = await fetch(url, {
          signal: AbortSignal.timeout(15000),
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const data = (await response.json()) as ArchiveResponse;
        const docs = data?.response?.docs ?? [];

        for (const doc of docs) {
          const identifier = doc.identifier?.trim();
          const title = normalizeField(doc.title).trim();
          const description = normalizeField(doc.description).trim();

          if (!identifier || !title) continue;
          if (JUNK_TITLE_PATTERN.test(title)) continue;

          // Exclude access-restricted or lending-library items that trigger 403/login screens
          if (
            doc['access-restricted-item'] === true ||
            doc['access-restricted-item'] === 'true'
          ) {
            continue;
          }

          const collections = toArray(doc.collection).map((c) => c.toLowerCase());
          if (collections.some((c) => BLOCKED_COLLECTIONS.has(c))) {
            continue;
          }

          const formats = toArray(doc.format);
          if (
            formats.length > 0 &&
            !formats.some((fmt) => PLAYABLE_VIDEO_FORMAT_PATTERN.test(fmt))
          ) {
            continue;
          }

          const thumbnailUrl = `https://archive.org/services/img/${encodeURIComponent(identifier)}`;
          const embedUrl = `https://archive.org/embed/${encodeURIComponent(identifier)}?autoplay=1`;

          items.push({
            title,
            description: description.slice(0, 240),
            studio,
            thumbnailUrl,
            source: {
              platform: 'internet_archive',
              videoId: identifier,
              embedUrl,
              thumbnailUrl,
            },
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Netwerkfout';
        errors.push(`Internet Archive (${studio}): ${msg}`);
      }
    })
  );

  return { items, errors };
}
