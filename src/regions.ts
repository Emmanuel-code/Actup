/**
 * Continents and countries for onboarding.
 *
 * The user picks a continent, then a country. The country sets their
 * "home deck" — free for them (see src/iap/shop.ts). Every country in
 * the picker has a built deck: the game is global, not Africa alone.
 *
 * Adding a country is two lines: the country here (with its deckId),
 * and its deck in src/decks/registry.ts.
 */

export type Country = {
  id: string;
  name: string;
  /** Deck id for this country's local edition, once it exists. */
  deckId?: string;
};

export type Continent = {
  id: string;
  name: string;
  countries: Country[];
};

export const CONTINENTS: Continent[] = [
  {
    id: 'africa',
    name: 'Africa',
    countries: [
      { id: 'ghana', name: 'Ghana', deckId: 'ghana' },
      { id: 'nigeria', name: 'Nigeria', deckId: 'nigeria' },
      { id: 'kenya', name: 'Kenya', deckId: 'kenya' },
      { id: 'south-africa', name: 'South Africa', deckId: 'south-africa' },
      { id: 'egypt', name: 'Egypt', deckId: 'egypt' },
    ],
  },
  {
    id: 'europe',
    name: 'Europe',
    countries: [
      { id: 'uk', name: 'United Kingdom', deckId: 'uk' },
      { id: 'france', name: 'France', deckId: 'france' },
      { id: 'germany', name: 'Germany', deckId: 'germany' },
      { id: 'spain', name: 'Spain', deckId: 'spain' },
      { id: 'italy', name: 'Italy', deckId: 'italy' },
      { id: 'netherlands', name: 'Netherlands', deckId: 'netherlands' },
      { id: 'turkey', name: 'Türkiye', deckId: 'turkey' },
    ],
  },
  {
    id: 'north-america',
    name: 'North America',
    countries: [
      { id: 'us', name: 'United States', deckId: 'us' },
      { id: 'canada', name: 'Canada', deckId: 'canada' },
      { id: 'mexico', name: 'Mexico', deckId: 'mexico' },
    ],
  },
  {
    id: 'asia',
    name: 'Asia',
    countries: [
      { id: 'india', name: 'India', deckId: 'india' },
      { id: 'japan', name: 'Japan', deckId: 'japan' },
      { id: 'china', name: 'China', deckId: 'china' },
      { id: 'south-korea', name: 'South Korea', deckId: 'south-korea' },
    ],
  },
  {
    id: 'south-america',
    name: 'South America',
    countries: [
      { id: 'brazil', name: 'Brazil', deckId: 'brazil' },
      { id: 'argentina', name: 'Argentina', deckId: 'argentina' },
    ],
  },
  {
    id: 'oceania',
    name: 'Oceania',
    countries: [{ id: 'australia', name: 'Australia', deckId: 'australia' }],
  },
];

export function getContinent(id: string | null): Continent | undefined {
  return CONTINENTS.find((c) => c.id === id);
}

export function getCountry(
  continentId: string | null,
  countryId: string | null,
): Country | undefined {
  return getContinent(continentId)?.countries.find((c) => c.id === countryId);
}

/** Every country in the picker, flattened, for "coming soon" listings. */
export function allCountries(): (Country & { continentId: string })[] {
  return CONTINENTS.flatMap((continent) =>
    continent.countries.map((country) => ({
      ...country,
      continentId: continent.id,
    })),
  );
}
