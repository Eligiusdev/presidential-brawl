import { useMemo, useState } from 'react';
import { fighterCountry } from '../data/fighterCountries';
import { REGION_TABS, matchesFilter, matchesSearch, type RegionFilter } from './CharacterSelect';
import type { PresidentData } from '../types/game';

const filterOrder: Partial<Record<RegionFilter, number>> = { all: 0, current: 1, former: 2 };
export const rosterCategories = REGION_TABS.filter(category => ['all', 'current', 'former', 'new', 'mythic'].includes(category.id))
  .sort((a, b) => (filterOrder[a.id] ?? 3) - (filterOrder[b.id] ?? 3));

export function useRosterGeography(roster: PresidentData[], filter: RegionFilter, query: string) {
  const [location, setLocation] = useState('');
  const countriesByContinent = useMemo(() => {
    const grouped = new Map<string, Map<string, { name: string; fighters: PresidentData[] }>>();
    const list = roster.filter(fighter => matchesFilter(fighter, filter));
    if (filter === 'current' || filter === 'former') {
      list.sort((a, b) => (b.termStart ?? 0) - (a.termStart ?? 0));
    }
    for (const fighter of list) {
      const country = fighterCountry(fighter.id);
      const continent = country?.continent ?? 'Sin región';
      const code = country?.code ?? 'other';
      const countries = grouped.get(continent) ?? new Map<string, { name: string; fighters: PresidentData[] }>();
      const group = countries.get(code) ?? { name: country?.name ?? 'Otros', fighters: [] };
      group.fighters.push(fighter);
      countries.set(code, group);
      grouped.set(continent, countries);
    }
    return [...grouped].sort(([a], [b]) => a.localeCompare(b, 'es')).map(([continent, countries]) => ({
      continent, countries: [...countries].sort(([, a], [, b]) => a.name.localeCompare(b.name, 'es')),
    }));
  }, [roster, filter]);
  const visibleCountries = countriesByContinent.flatMap(({ continent, countries }) =>
    countries.flatMap(([code, group]) => {
      if (location && location !== code && location !== continent) return [];
      const fighters = group.fighters.filter(fighter => matchesSearch(fighter, query));
      return fighters.length ? [{ code, continent, name: group.name, fighters }] : [];
    }));
  return { countriesByContinent, visibleCountries, location, setLocation };
}

type Geography = ReturnType<typeof useRosterGeography>;

export function RosterGeography({ geography }: { geography: Geography }) {
  const { countriesByContinent, location, setLocation } = geography;
  return <select aria-label="Filtrar por continente o país" value={location}
    onChange={event => setLocation(event.target.value)}>
    <option value="">Continente o país</option>
    {countriesByContinent.map(({ continent, countries }) => <optgroup key={continent} label={continent}>
      <option value={continent}>Todo · {continent}</option>
      {countries.map(([code, group]) => <option key={code} value={code}>{group.name}</option>)}
    </optgroup>)}
  </select>;
}
