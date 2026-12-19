// 場所の検索。OpenStreetMap（Nominatim）を使い、駅と住所は国土地理院の検索で補う。どちらも無料・登録不要。
// Nominatim の利用規約（https://operations.osmfoundation.org/policies/nominatim/）に合わせ、
// 「検索」を押したときだけ、1秒に1回までにする。入力中の候補表示には使わない（禁止されている）。
// 国土地理院の検索は公式に保証された窓口ではないので、使えないときは OpenStreetMap だけで続ける。
import { prefectures } from './place-name.js?v=ui3-5';

const OSM = 'https://nominatim.openstreetmap.org/search';
const GSI = 'https://msearch.gsi.go.jp/address-search/AddressSearch';
const minIntervalMs = 1100;
const maxResults = 8;
const cache = new Map();
let nextAt = 0;

export const normalizeName = text => String(text ?? '').normalize('NFKC').replace(/\s+/g, '').toLocaleLowerCase('ja');
const isStation = text => /駅$/.test(normalizeName(text));

// 近い場所どうしの比較に使う、おおまかな距離（m）
export function roughMeters(a, b) {
  const k = Math.PI / 180;
  const east = (((b.longitude - a.longitude + 540) % 360) - 180) * Math.cos((a.latitude + b.latitude) / 2 * k);
  return Math.hypot(east, b.latitude - a.latitude) * 111_195;
}

// 大きな駅は路線ごとに点が分かれているので、近いものをまとめ、真ん中に一番近い点を使う。
export function mergeNearby(places, meters = 1000) {
  const groups = [];
  for (const place of places) {
    const group = groups.find(items => normalizeName(items[0].name) === normalizeName(place.name) && roughMeters(items[0], place) < meters);
    if (group) group.push(place);
    else groups.push([place]);
  }
  return groups.map(items => {
    const middle = {
      latitude: items.reduce((sum, item) => sum + item.latitude, 0) / items.length,
      longitude: items.reduce((sum, item) => sum + item.longitude, 0) / items.length,
    };
    return items.reduce((best, item) => roughMeters(item, middle) < roughMeters(best, middle) ? item : best);
  });
}

export function readGsi(data, query) {
  if (!Array.isArray(data)) return [];
  const places = data.map(item => ({
    name: String(item?.properties?.title ?? '').normalize('NFKC'),
    area: prefectures[Math.floor(Number(item?.properties?.addressCode) / 1000) - 1] ?? '',
    latitude: Number(item?.geometry?.coordinates?.[1]),
    longitude: Number(item?.geometry?.coordinates?.[0]),
  })).filter(place => place.name && Number.isFinite(place.latitude) && Number.isFinite(place.longitude));
  const exact = places.filter(place => normalizeName(place.name) === normalizeName(query));
  if (exact.length) return mergeNearby(exact);
  // 番地まで入れた住所は候補がわずかになる。多いときは関係のない地名なので使わない。
  return /\d/.test(normalizeName(query)) && places.length <= 3 ? places : [];
}

export function readOsm(data, query, worldwide = false) {
  if (!Array.isArray(data)) return [];
  const wanted = normalizeName(query);
  const japanese = /[぀-ヿ㐀-鿿]/.test(wanted);
  const places = data.filter(item => item?.category !== 'highway' && item?.type !== 'subway_entrance').map(item => {
    const address = item.address ?? {};
    const code = /^JP-(\d{2})$/.exec(address['ISO3166-2-lvl4'] ?? '');
    const local = address.city ?? address.town ?? address.village ?? address.municipality ?? address.county ?? '';
    const region = address.province ?? address.state ?? (code ? prefectures[Number(code[1]) - 1] ?? '' : '');
    const name = item.name || String(item.display_name ?? '').split(',')[0];
    const country = address.country_code && address.country_code !== 'jp' ? address.country ?? '' : '';
    return {
      name, area: [country, region, local].filter((part, i, all) => part && part !== name && all.indexOf(part) === i).join(' '),
      latitude: Number(item.lat), longitude: Number(item.lon),
    };
  }).filter(place => place.name && Number.isFinite(place.latitude) && Number.isFinite(place.longitude));
  // 世界中から探すと、日本語では無関係な都市が混ざるので、名前が合うものだけにする。
  const related = worldwide && japanese ? places.filter(place => normalizeName(place.name).includes(wanted)) : places;
  return mergeNearby(related, 500);
}

async function getJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(url, { headers: { Accept: 'application/json' }, signal: controller.signal });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function askOsm(query, worldwide) {
  const at = Math.max(Date.now(), nextAt);
  nextAt = at + minIntervalMs;
  if (at > Date.now()) await new Promise(resolve => setTimeout(resolve, at - Date.now()));
  const params = new URLSearchParams({ format: 'jsonv2', limit: '10', addressdetails: '1', 'accept-language': 'ja', q: query });
  if (!worldwide) params.set('countrycodes', 'jp');
  return readOsm(await getJson(OSM + '?' + params), query, worldwide);
}

export async function searchPlaces(text) {
  const query = String(text ?? '').normalize('NFKC').trim().slice(0, 100);
  if (!query) return [];
  const key = normalizeName(query);
  if (cache.has(key)) return cache.get(key);
  const fromGsi = await getJson(GSI + '?' + new URLSearchParams({ q: query })).then(data => readGsi(data, query)).catch(() => []);
  let places = fromGsi;
  // 駅は国土地理院の結果で足りる。それ以外は OpenStreetMap の結果を先に並べる。
  if (!(isStation(query) && fromGsi.length)) {
    try {
      let fromOsm = await askOsm(query, false);
      if (!fromOsm.length && !fromGsi.length) fromOsm = await askOsm(query, true);
      places = mergeNearby([...fromOsm, ...fromGsi], 500);
    } catch (error) {
      if (!fromGsi.length) throw error;
    }
  }
  places = places.slice(0, maxResults);
  cache.set(key, places);
  return places;
}
