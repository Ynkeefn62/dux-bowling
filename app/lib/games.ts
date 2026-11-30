// The seven games, in one place. Pages, forms, emails and graphics all read from here.
//
// Every fact below traces to a governing-body document or a published source (listed in SOURCES).
// If a number is not verified, it is not here. Equipment figures use "about" where specs vary.

export type GameKey = 'tenpin' | 'duckpin' | 'rbduck' | 'candlepin' | 'fivepin' | 'ninepin' | 'texas9';

export const GAME_KEYS: GameKey[] = ['tenpin', 'duckpin', 'rbduck', 'candlepin', 'fivepin', 'ninepin', 'texas9'];

export type Rack = 'triangle' | 'v' | 'diamond';

export type Game = {
  key: GameKey;
  name: string;
  /** Short label for chips and tight spaces. */
  short: string;
  /** Other names the game goes by. */
  aka?: string;
  rack: Rack;
  pins: number;
  /** Stat strip: balls per frame, or a word when the game has no frames. */
  balls: string;
  /** The three-second sentence. */
  glance: string;
  /** One paragraph for people who read on. */
  read: string;
  facts: { label: string; value: string }[];
  /** One rule each, short enough for a card. */
  nuances: { title: string; body: string }[];
  where: string;
  body: string;
  /** What sets pins today, in public, general terms. */
  machines: string;
};

export const GAMES: Record<GameKey, Game> = {
  tenpin: {
    key: 'tenpin',
    name: 'Tenpin',
    short: 'Tenpin',
    aka: 'Ten-pin, or just "bowling" in most of the world',
    rack: 'triangle',
    pins: 10,
    balls: '2',
    glance: 'The big ball, the big pins, two shots a frame. The version most of the world knows.',
    read:
      'A ball of up to 16 lb with finger holes, rolled at ten 15 in pins set in a triangle 12 in apart. Knock them all down with the first ball for a strike, with two for a spare. Twelve strikes in a row is a perfect 300.',
    facts: [
      { label: 'Pins', value: '10 in a triangle, 12 in apart' },
      { label: 'Pin', value: '15 in tall, about 3 1/2 lb' },
      { label: 'Ball', value: 'About 8 1/2 in, up to 16 lb, finger holes' },
      { label: 'Balls a frame', value: '2 (up to 3 in the tenth)' },
      { label: 'Fallen pins', value: 'Cleared between balls' },
      { label: 'Perfect game', value: '300' },
    ],
    nuances: [
      { title: 'Strikes carry forward', body: 'A strike is worth 10 plus your next two balls; a spare is 10 plus your next one.' },
      { title: 'Two kinds of machine', body: 'USBC has certified string pinsetters as their own category since 2023, separate from free-fall machines.' },
    ],
    where: 'Everywhere. About 3,400 certified centers in the United States alone.',
    body: 'United States Bowling Congress (USBC)',
    machines: 'Free-fall and string pinsetters from several manufacturers.',
  },
  duckpin: {
    key: 'duckpin',
    name: 'Duckpin',
    short: 'Duckpin',
    rack: 'triangle',
    pins: 10,
    balls: '3',
    glance: 'Three balls. Small pins. No finger holes. Nobody has ever bowled a 300.',
    read:
      'The same triangle as tenpin, with squat pins about 9 1/2 in tall and a ball you hold in your palm. You get three balls a frame, and you need them: the record game is 279, and in more than a century no one has bowled a certified 300.',
    facts: [
      { label: 'Pins', value: '10 in a triangle, 12 in apart' },
      { label: 'Pin', value: 'About 9 1/2 in tall, about 1 1/2 lb' },
      { label: 'Ball', value: '4 3/4 to 5 in, up to 3 lb 12 oz, no holes' },
      { label: 'Balls a frame', value: 'Up to 3' },
      { label: 'Fallen pins', value: 'Cleared between balls' },
      { label: 'Record game', value: '279 (Pete Signore Jr., 1992). No 300 yet.' },
    ],
    nuances: [
      { title: 'The ball can slip through', body: 'Pins 12 in apart leave a gap of almost 8 in. A 5 in ball can roll between two pins and touch neither.' },
      { title: 'Ten in three', body: 'Clear the deck on your third ball and you score 10 for the frame, with no bonus.' },
      { title: 'No new machine since 1973', body: 'The last freestanding duckpin pinsetter was built in 1973. Houses keep them running on salvaged parts.' },
    ],
    where: 'Maryland and the Mid-Atlantic, plus pockets of New England. About 35 centers remain.',
    body: 'National Duckpin Bowling Congress (NDBC), founded 1927',
    machines: 'Freestanding machines built before 1973, kept alive on salvaged parts, plus string machines.',
  },
  rbduck: {
    key: 'rbduck',
    name: 'Rubber band duckpin',
    short: 'Rubber band',
    aka: 'Petites quilles in Quebec',
    rack: 'triangle',
    pins: 10,
    balls: '2',
    glance: 'Duckpins with a rubber belt. Livelier pins, tenpin scoring, and 300 is possible.',
    read:
      'A hard rubber band around the belly of each duckpin makes the pins kick harder off each other, so more of them fall. The game drops to two balls a frame and scores exactly like tenpin, and unlike regular duckpin, perfect games have been bowled.',
    facts: [
      { label: 'Pins', value: '10 in a triangle, 12 in apart' },
      { label: 'Pin', value: 'A duckpin with a hard rubber band around the belly' },
      { label: 'Ball', value: 'Small, hand-held, no holes' },
      { label: 'Balls a frame', value: '2, scored like tenpin' },
      { label: 'Fallen pins', value: 'Cleared between balls' },
      { label: 'Perfect game', value: '300, and it has been bowled' },
    ],
    nuances: [
      { title: 'Why the band', body: 'William Wuerthele added it around Pittsburgh in 1905 to make pins rebound harder in collisions.' },
      { title: 'Same deck, new game', body: 'Same pin size and triangle as duckpin. The band alone changes the scoring and the strategy.' },
    ],
    where: 'Mostly Quebec, where it is called petites quilles, plus a few clubs around Pittsburgh.',
    body: 'Quebec clubs and leagues',
    machines: 'Mostly string machines.',
  },
  candlepin: {
    key: 'candlepin',
    name: 'Candlepin',
    short: 'Candlepin',
    rack: 'triangle',
    pins: 10,
    balls: '3',
    glance: 'Thin pins that stay where they fall, and your next ball can knock them back into play.',
    read:
      'Tall, skinny pins 15 3/4 in high that taper at both ends, and a 4 1/2 in ball that weighs about as much as one of them. Fallen pins, called wood, stay on the deck between balls, and bowlers use them to take out what is still standing.',
    facts: [
      { label: 'Pins', value: '10 in a triangle, 12 in apart' },
      { label: 'Pin', value: '15 3/4 in tall, up to 2 lb 8 oz, no top or bottom' },
      { label: 'Ball', value: '4 1/2 in, up to 2 lb 7 oz, no holes' },
      { label: 'Balls a box', value: 'Up to 3' },
      { label: 'Fallen pins', value: 'Stay on the deck as live wood' },
      { label: 'Record game', value: '245 (Ralph Semb, 1984; Chris Sargent, 2011). No 300 yet.' },
    ],
    nuances: [
      { title: 'Wood is live', body: 'Fallen pins behind the deadwood line, 24 in in front of the head pin, stay in play for your next ball.' },
      { title: 'Lob line', body: 'The ball must touch down before a line 10 ft past the foul line, or the pins it knocks down do not count.' },
      { title: 'Ball weighs like a pin', body: 'Pin and ball each weigh about 2 1/2 lb, so the ball deflects off pins instead of plowing through.' },
    ],
    where: 'New England and the Maritime provinces of Canada.',
    body: 'International Candlepin Bowling Association (ICBA); first played in Worcester, Mass., in 1880',
    machines: 'Automatic candlepin pinsetters date to the Bowl-Mor, invented in 1947.',
  },
  fivepin: {
    key: 'fivepin',
    name: 'Five-pin',
    short: 'Five-pin',
    aka: 'Canadian five-pin',
    rack: 'v',
    pins: 5,
    balls: '3',
    glance: "Canada's game. Five pins in a V, each worth a different number of points.",
    read:
      'Five pins midway in size between a duckpin and a tenpin, each with a rubber band, set in a V. The center pin is worth 5, the next two 3 each and the outside two 2 each, so a frame is worth 15 and a perfect game is 450.',
    facts: [
      { label: 'Pins', value: '5 in a V, 18 in or 17 in apart' },
      { label: 'Pin', value: '12 3/8 to 12 1/2 in tall, with a rubber band' },
      { label: 'Ball', value: '4 3/4 to 5 in, up to 3 lb 12 oz, no finger holes' },
      { label: 'Balls a frame', value: '3' },
      { label: 'Fallen pins', value: 'Cleared before every ball' },
      { label: 'Perfect game', value: '450' },
    ],
    nuances: [
      { title: 'Pins have values', body: 'Left to right the pins are worth 2, 3, 5, 3 and 2. Which pins you leave matters, not just how many.' },
      { title: 'Free-fall is nearly gone', body: 'As of August 2024 only 18 active free-fall five-pin lanes remained. Nearly everyone else bowls on string machines.' },
    ],
    where: 'Every Canadian province and territory.',
    body: "Canadian 5 Pin Bowlers' Association (C5PBA); invented by Thomas F. Ryan in Toronto around 1909",
    machines: 'Mostly string machines; a handful of free-fall lanes remain.',
  },
  ninepin: {
    key: 'ninepin',
    name: 'Nine-pin',
    short: 'Nine-pin',
    aka: 'Kegeln, or Classic nine-pin',
    rack: 'diamond',
    pins: 9,
    balls: 'No frames',
    glance: "Europe's game. Nine pins in a diamond, a king in the middle, and no frames at all.",
    read:
      'Nine pins stand in a diamond with the king pin at its center, about 64 ft from where the bowler throws. A game is 120 throws across four lanes. On each lane, 15 full throws reset all nine pins every time, then 15 clearing throws leave fallen pins out until every pin is down.',
    facts: [
      { label: 'Pins', value: '9 in a diamond, king pin in the center' },
      { label: 'Pin', value: 'About 15 3/4 in tall, about 3 lb 10 oz' },
      { label: 'Ball', value: '6.3 in, about 6 1/4 lb, no holes' },
      { label: 'A game', value: '120 throws, 30 on each of four lanes' },
      { label: 'Fallen pins', value: 'Reset every throw, then held out on clearing throws' },
      { label: 'Score', value: 'Total pins knocked down' },
    ],
    nuances: [
      { title: 'Full and clearing', body: 'Half your throws are at a full diamond. The other half chase down what is left until all nine fall.' },
      { title: 'Its own lane', body: 'About 64 ft to the first pin and wider than a tenpin lane, so it needs its own lane end, not a swap.' },
    ],
    where: 'Germany, Austria, the Czech Republic, Slovakia, Hungary, Croatia, Serbia, Slovenia and more.',
    body: 'World Ninepin Bowling Association (WNBA)',
    machines: 'String pinsetters are the standard.',
  },
  texas9: {
    key: 'texas9',
    name: 'Texas nine-pin',
    short: 'Texas 9-pin',
    aka: 'Hill Country nine-pin',
    rack: 'diamond',
    pins: 9,
    balls: '2',
    glance: 'A German game kept alive in Texas club halls, with a red king pin and pins still set by hand.',
    read:
      'Tenpin balls and tenpin-size pins on a tenpin lane, but nine pins in a diamond with a red king in the middle. Knock down all nine and your team scores 9. Knock down the eight around the king and leave it standing, and you score 12. Most other rolls score nothing.',
    facts: [
      { label: 'Pins', value: '9 in a diamond, red king pin in the center' },
      { label: 'Pin', value: 'Same size as a tenpin' },
      { label: 'Ball', value: 'Tenpin balls, with finger holes' },
      { label: 'Balls', value: '2 per bowler, played as a team' },
      { label: 'Scoring', value: 'All nine = 9. All but the king = 12.' },
      { label: 'Pinsetter', value: 'A person' },
    ],
    nuances: [
      { title: 'Spare the king', body: 'The best roll leaves the king standing: eight pins down earns 12, while all nine earns only 9.' },
      { title: 'Set by hand', body: 'Halls still set the pins and keep score by hand. At one, the scoreboard is a chalkboard.' },
      { title: 'Older than Texas', body: 'The Republic of Texas taxed ninepin alleys in 1837, its very first Congress.' },
    ],
    where: 'Club halls in Bexar, Comal and Guadalupe counties, home to the only active ninepin leagues in the United States.',
    body: 'Community bowling clubs; no national body',
    machines: 'None. A person sets the pins.',
  },
};

export const GAME_LIST: Game[] = GAME_KEYS.map((k) => GAMES[k]);

/** Label for a stored key, with a safe fallback for unknown values. */
export const gameName = (k: string) => (GAMES as Record<string, Game>)[k]?.name ?? k;

/** Published sources behind the facts above. Shown on the Games page. */
export const SOURCES: { label: string; href: string }[] = [
  { label: 'USBC Equipment Specifications and Certifications Manual', href: 'https://bowl.com/' },
  { label: 'National Duckpin Bowling Congress', href: 'https://www.nationalduckpins.com/' },
  { label: 'International Candlepin Bowling Association', href: 'https://www.candlepin.org/' },
  { label: "Canadian 5 Pin Bowlers' Association", href: 'https://www.c5pba.ca/' },
  { label: 'World Ninepin Bowling Association', href: 'https://www.world-ninepins.org/' },
  { label: 'Handbook of Texas: Ninepin bowling', href: 'https://www.tshaonline.org/handbook/entries/ninepin-bowling' },
  { label: 'Wikipedia: duckpin, candlepin, five-pin and nine-pin bowling', href: 'https://en.wikipedia.org/wiki/Duckpin_bowling' },
];
