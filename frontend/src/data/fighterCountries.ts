const continents = {
  US: 'América del Norte', MX: 'América del Norte', SV: 'América del Norte',
  HN: 'América del Norte', CU: 'América del Norte', NI: 'América del Norte',
  VE: 'América del Sur', AR: 'América del Sur', CL: 'América del Sur',
  EC: 'América del Sur', UY: 'América del Sur', BR: 'América del Sur', CO: 'América del Sur',
  FR: 'Europa', AT: 'Europa', CZ: 'Europa', PL: 'Europa', IT: 'Europa', FI: 'Europa',
  IE: 'Europa', ES: 'Europa', RU: 'Europa', HU: 'Europa', GR: 'Europa', BG: 'Europa',
  'GB-SCT': 'Europa',
  ZA: 'África', BF: 'África', GH: 'África', TZ: 'África',
  TR: 'Asia', TW: 'Asia', IN: 'Asia', JP: 'Asia', MN: 'Asia', CN: 'Asia', KP: 'Asia',
} as const;

type CountryCode = keyof typeof continents;

const countries: Partial<Record<string, CountryCode>> = {
  washington: 'US', lincoln: 'US', teddy: 'US', fdr: 'US', eisenhower: 'US',
  kennedy: 'US', trump: 'US', biden: 'US', obama: 'US',
  bolivar: 'VE', maduro: 'VE', sucre: 'VE',
  sanmartin: 'AR', sarmiento: 'AR', milei: 'AR',
  juarez: 'MX', cardenas: 'MX', sheinbaum: 'MX',
  ohiggins: 'CL', allende: 'CL', kast: 'CL',
  alfaro: 'EC', noboa: 'EC', batlle: 'UY', artigas: 'UY', mujica: 'UY',
  vargas: 'BR', kubitschek: 'BR', lula: 'BR',
  degaulle: 'FR', mitterrand: 'FR', chirac: 'FR', macron: 'FR',
  napoleon: 'FR', antoinette: 'AT', juana: 'FR',
  masaryk: 'CZ', havel: 'CZ', walesa: 'PL', pertini: 'IT',
  kekkonen: 'FI', simo: 'FI', robinson: 'IE', mandela: 'ZA', sankara: 'BF',
  nkrumah: 'GH', nyerere: 'TZ', ataturk: 'TR', sunyatsen: 'TW', kalam: 'IN',
  musashi: 'JP', policarpa: 'CO', ricaurte: 'CO', abelardo: 'CO', petro: 'CO',
  uribe: 'CO', santos: 'CO', duque: 'CO', elcid: 'ES',
  bukele: 'SV', putin: 'RU', bathory: 'HU', xiomara: 'HN',
  diazcanel: 'CU', ortega: 'NI', gengis: 'MN', xijinping: 'CN', kimjongun: 'KP',
  wallace: 'GB-SCT', aquiles: 'GR', alejandro: 'GR', cesar: 'IT', espartaco: 'BG',
};

const regionNames = new Intl.DisplayNames(['es'], { type: 'region' });
const scotland = '\u{1f3f4}\u{e0067}\u{e0062}\u{e0073}\u{e0063}\u{e0074}\u{e007f}';

export const historicalCountryReference = new Set(['aquiles', 'alejandro', 'cesar', 'espartaco']);

export function fighterCountry(id: string) {
  const code = countries[id];
  if (!code) return undefined;
  return {
    code,
    name: code === 'GB-SCT' ? 'Escocia' : regionNames.of(code) ?? code,
    continent: continents[code],
    flag: code === 'GB-SCT' ? scotland
      : String.fromCodePoint(...[...code].map(letter => 0x1f1e6 + letter.charCodeAt(0) - 65)),
    asset: `${import.meta.env.BASE_URL}assets/flags/${code.toLowerCase()}.svg`,
  };
}
