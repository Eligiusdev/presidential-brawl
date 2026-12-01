import { fighterCountry } from '../data/fighterCountries';
import type { PresidentData } from '../types/game';

export function FighterName({ fighter, name = fighter.name }: { fighter: PresidentData; name?: string }) {
  const country = fighterCountry(fighter.id);
  return <>{country && <><span className="fighter-flag" role="img" aria-label={country.name} title={country.name}>{country.flag}</span> </>}{name}</>;
}
