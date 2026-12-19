import { loadFavorites, saveFavorites } from './favorites.js?v=ui2-4';
import { validateDestination, validateCoordinates } from './destination.js?v=ui1-coordinates1';
import { updateDestination } from './navigation-ui.js';
import { parseCoordinate } from './coordinates.js?v=ui1-coordinates2';
import { parseDestinationInput } from './destination-input.js?v=ui1-6';
import { calculateNavigation } from './navigation.js';
import { searchPlaces, normalizeName, roughMeters } from './place-search.js?v=ui3-3';
import { openTab } from './tabs.js?v=ui3-3';
import { openSheet, closeSheet, keepFieldsVisible } from './sheet.js?v=ui1-8-full1';

const byId = id => document.getElementById(id);
const dialog = byId('spots-dialog');
const list = byId('spot-list');
const form = byId('spot-form');
const nameInput = byId('spot-name');
const latitude = byId('spot-latitude');
const longitude = byId('spot-longitude');
const pastedCoordinates = byId('spot-coordinates');
const preview = byId('coordinate-preview');
const confirmation = byId('coordinate-confirmation');
const confirmCoordinates = byId('confirm-coordinates');
const confirmationDistance = 100;
const details = byId('coordinate-details');
const status = byId('spot-status');
const listMessage = byId('spots-message');
const submitSpot = byId('submit-spot');
const coordinatesStep = byId('coordinates-step');
let state;
let editing = null;
let unsaved = null; // 保存領域を使えないときだけ、選んだ場所を開いているあいだ覚えておく
let here = null;
let coordinateSource = 'individual';
const addButton = byId('new-spot');

function readCoordinates() {
  return coordinateSource === 'paste' ? parseDestinationInput(pastedCoordinates.value)
    : { ...validateCoordinates(parseCoordinate(latitude.value), parseCoordinate(longitude.value)), method: 'individual' };
}

function showCoordinates() {
  coordinatesStep.classList.remove('step-complete');
  confirmation.hidden = true;
  confirmCoordinates.checked = false;
  try {
    const coordinates = readCoordinates();
    if (coordinateSource === 'paste') {
      latitude.value = coordinates.latitude;
      longitude.value = coordinates.longitude;
    }
    const codeDetails = coordinates.fullCode ? ' ／ フルPlus Code ' + coordinates.fullCode : '';
    const regionDetails = coordinates.regionName ? ' ／ 復元に使用した地域 ' + coordinates.regionName + '（区役所を基準にした候補）' : '';
    coordinatesStep.classList.add('step-complete');
    const method = coordinates.method === 'plus' ? 'Plus Codeを使用' : coordinates.method === 'both'
      ? '両方を読み取り、緯度・経度を優先' : '緯度・経度を使用';
    const difference = coordinates.method === 'both' ? ' ／ 2つの位置の差：約 ' + Math.round(coordinates.differenceMeters) + ' m' : '';
    confirmation.hidden = !(coordinates.differenceMeters > confirmationDistance);
    preview.textContent = '使用する座標　緯度 ' + coordinates.latitude + ' ／ 経度 ' + coordinates.longitude + ' ／ ' +
      method + codeDetails + regionDetails + difference;
    preview.dataset.error = 'false';
  } catch (error) {
    const empty = coordinateSource === 'individual' && !latitude.value.trim() && !longitude.value.trim();
    preview.textContent = empty ? '' : error.message;
    preview.dataset.error = String(!empty);
  }
}

function message(text = '', error = false) {
  // 追加・編集の画面を開いているときはその中に、そうでなければ一覧に出す
  for (const element of [status, listMessage]) {
    element.textContent = (element === status) === dialog.open ? text : '';
    element.dataset.error = String(error);
  }
}

const SVG = 'http://www.w3.org/2000/svg';
function pinMark() {
  const mark = document.createElement('span');
  const svg = document.createElementNS(SVG, 'svg');
  const path = document.createElementNS(SVG, 'path');
  const dot = document.createElementNS(SVG, 'circle');
  mark.className = 'spot-mark';
  svg.setAttribute('class', 'icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', 'M12 21.2s-7-6.2-7-11.4a7 7 0 0 1 14 0c0 5.2-7 11.4-7 11.4z');
  for (const [name, value] of [['cx', 12], ['cy', 9.8], ['r', 2.5]]) dot.setAttribute(name, value);
  svg.append(path, dot);
  mark.append(svg);
  return mark;
}

function distanceText(place) {
  if (!here) return '';
  const meters = calculateNavigation(here, place).distanceMeters;
  return meters < 1000 ? Math.round(meters) + ' m' : meters < 100_000 ? (meters / 1000).toFixed(2) + ' km' : Math.round(meters / 1000) + ' km';
}

// 一覧と検索結果で共通の1行
function placeRow(place, selected, choose) {
  const row = document.createElement('li');
  const button = document.createElement('button');
  const text = document.createElement('span');
  const note = document.createElement('small');
  button.type = 'button';
  button.className = 'spot';
  button.setAttribute('aria-pressed', String(selected));
  note.textContent = [place.area, distanceText(place)].filter(Boolean).join('・');
  text.append(place.name, note);
  button.append(pinMark(), text);
  if (selected) {
    const now = document.createElement('span');
    now.className = 'now';
    now.textContent = '目的地';
    button.append(now);
  }
  button.addEventListener('click', choose);
  row.append(button);
  return row;
}

function renderList() {
  const rows = (state?.spots ?? []).map(spot => {
    const row = placeRow(spot, spot.id === state.selectedId, () => {
      if (commit({ ...state, selectedId: spot.id })) openTab('compass');
    });
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'spot-edit';
    edit.textContent = '⋯';
    edit.setAttribute('aria-label', spot.name + 'を編集');
    edit.addEventListener('click', () => openEditor(spot));
    row.append(edit);
    return row;
  });
  if (state && rows.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'status';
    empty.textContent = '検索するか、座標から追加すると、ここに並びます。';
    rows.push(empty);
  }
  list.replaceChildren(...rows);
}

function publish() {
  updateDestination(unsaved ?? state?.spots.find(spot => spot.id === state.selectedId) ?? null);
}

function commit(next) {
  try {
    saveFavorites(next);
  } catch {
    message('変更を保存できませんでした。端末の保存設定や空き容量を確認してください。', true);
    return false;
  }
  state = next;
  unsaved = null;
  publish();
  renderList();
  message();
  return true;
}

// 検索で見つけた場所を、保存して目的地にする。同じ場所がもうあれば、それを選ぶ。
function useSpot(place) {
  const spot = validateDestination(place.name, place.latitude, place.longitude);
  if (!state) {
    unsaved = spot;   // 読めなくなった保存内容を上書きしない
    publish();
    return true;
  }
  const same = state.spots.find(item => normalizeName(item.name) === normalizeName(spot.name) && roughMeters(item, spot) < 100);
  if (same) return commit({ ...state, selectedId: same.id });
  const id = crypto.randomUUID();
  return commit({ spots: [...state.spots, { id, ...spot }], selectedId: id });
}

function openEditor(spot) {
  if (!state) return;
  editing = spot?.id ?? null;
  byId('spots-title').textContent = editing ? 'スポットを編集' : 'スポットを追加';
  submitSpot.textContent = editing ? '保存' : '保存して目的地にする';
  byId('delete-spot').hidden = !editing;
  nameInput.value = spot?.name ?? '';
  byId('name-step').classList.toggle('step-complete', Boolean(nameInput.value.trim()));
  byId('map-step').classList.remove('step-complete');
  latitude.value = spot?.latitude ?? '';
  longitude.value = spot?.longitude ?? '';
  pastedCoordinates.value = '';
  coordinateSource = 'individual';
  details.open = false;
  byId('coordinate-help').open = false;
  showCoordinates();
  message();
  openSheet(dialog, byId('spots-title'));
  dialog.querySelector('.sheet-content').scrollTop = 0;
}

try {
  state = loadFavorites();
  publish();
} catch {
  message('保存したスポットを読み込めません。ブラウザの保存設定を確認してください。', true);
  addButton.disabled = true;
}
renderList();

nameInput.addEventListener('input', () => byId('name-step').classList.toggle('step-complete', Boolean(nameInput.value.trim())));
form.querySelector('.map-link').addEventListener('click', () => byId('map-step').classList.add('step-complete'));
pastedCoordinates.addEventListener('input', () => {
  coordinateSource = 'paste';
  message();
  showCoordinates();
});
for (const input of [latitude, longitude]) {
  input.addEventListener('input', () => {
    coordinateSource = 'individual';
    pastedCoordinates.value = '';
    message();
    showCoordinates();
  });
}
const helpButtons = [byId('help-iphone'), byId('help-pc')];
const helpSteps = [byId('help-iphone-steps'), byId('help-pc-steps')];
helpButtons.forEach((button, selected) => {
  button.addEventListener('click', () => {
    helpButtons.forEach((item, index) => {
      item.setAttribute('aria-pressed', String(index === selected));
      helpSteps[index].hidden = index !== selected;
    });
  });
});
addButton.addEventListener('click', () => openEditor());
byId('back-from-destination').addEventListener('click', () => closeSheet(dialog));
dialog.addEventListener('cancel', event => {
  event.preventDefault();
  closeSheet(dialog);
});
keepFieldsVisible(dialog);
form.addEventListener('submit', event => {
  event.preventDefault();
  try {
    const coordinates = readCoordinates();
    if (coordinates.differenceMeters > confirmationDistance && !confirmCoordinates.checked) {
      message('緯度・経度とPlus Codeの位置が離れています。確認欄にチェックしてから設定してください。', true);
      confirmCoordinates.focus();
      return;
    }
    const name = nameInput.value.trim();
    const destination = validateDestination(name, coordinates.latitude, coordinates.longitude);
    const id = editing ?? crypto.randomUUID();
    const spot = { id, ...destination };
    const spots = editing ? state.spots.map(item => item.id === id ? spot : item) : [...state.spots, spot];
    if (commit({ spots, selectedId: editing ? state.selectedId : id })) {
      closeSheet(dialog);
      if (!editing) openTab('compass');
    }
  } catch (error) {
    message(error.message, true);
  }
});
byId('delete-spot').addEventListener('click', () => {
  if (!editing) return;
  const spots = state.spots.filter(spot => spot.id !== editing);
  const selectedId = state.selectedId === editing ? null : state.selectedId;
  if (commit({ spots, selectedId })) closeSheet(dialog);
});

// 一覧の距離は、現在地が 20 m 以上動いたときだけ書き直す。
window.addEventListener('planetes:navigation', event => {
  const position = event.detail.position;
  if (!position || (here && roughMeters(here, position) < 20)) return;
  here = { latitude: position.latitude, longitude: position.longitude };
  renderList();
});

// ---- 場所の検索 ----
const query = byId('place-query');
const results = byId('search-results');
const credit = byId('search-credit');
const searchMessage = byId('search-message');
const searchButton = byId('search-submit');
const guide = '場所の名前や住所を入れて「検索」を押します。入れた言葉は、OpenStreetMap と国土地理院の検索に送られます。';
let searchId = 0;
function say(text, error = false) {
  searchMessage.textContent = text;
  searchMessage.dataset.error = String(error);
}
window.addEventListener('planetes:page', event => {
  if (event.detail.sub !== 'search') return;
  searchId += 1;
  searchButton.disabled = false;
  query.value = '';
  results.replaceChildren();
  credit.hidden = true;
  say(guide);
  query.focus({ preventScroll: true });
});
byId('search-form').addEventListener('submit', async event => {
  event.preventDefault();
  const text = query.value.trim();
  if (!text || searchButton.disabled) return;
  const id = ++searchId;
  query.blur();
  searchButton.disabled = true;
  results.replaceChildren();
  credit.hidden = true;
  say('探しています…');
  try {
    const places = await searchPlaces(text);
    if (id !== searchId) return;
    say(places.length ? '' : '見つかりませんでした。別の言葉で試すか、Google マップの座標から追加してください。');
    results.replaceChildren(...places.map(place => placeRow(place, false, () => { if (useSpot(place)) openTab('compass'); })));
    credit.hidden = !places.length;
  } catch {
    if (id === searchId) say('検索できませんでした。通信状況を確認して、もう一度試してください。', true);
  } finally {
    if (id === searchId) searchButton.disabled = false;
  }
});
