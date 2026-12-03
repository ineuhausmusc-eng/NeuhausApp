// Welcome pairs and accent colors from SwiftShift’s Compare screen.
const pairs = [
  [{ file: 'studio', accent: '#CCA3FF', shade: '#A87AF8' }, { file: 'clinic', accent: '#76F5E1', shade: '#44DDC9' }],
  [{ file: 'book-conservator', accent: '#F9D799', shade: '#F0B668' }, { file: 'bicycle-mechanic', accent: '#7CE9E7', shade: '#42C9D2' }],
  [{ file: 'plaza', accent: '#FFB77D', shade: '#F79457' }, { file: 'escalator', accent: '#99D9FF', shade: '#5DBAFF' }],
  [{ file: 'florist', accent: '#FFBFD0', shade: '#F994B5' }, { file: 'recording-engineer', accent: '#9CC3FF', shade: '#719BF8' }],
  [{ file: 'workshop', accent: '#FFDA69', shade: '#FEB932' }, { file: 'kitchen', accent: '#FFB697', shade: '#F48B6A' }],
  [{ file: 'tailor', accent: '#F7AFDF', shade: '#E186C2' }, { file: 'coffee-roaster', accent: '#D9E497', shade: '#B4C569' }],
  [{ file: 'campus', accent: '#F1C19C', shade: '#DC9B71' }, { file: 'crosswalk', accent: '#ADCEFF', shade: '#77ACFF' }],
  [{ file: 'physical-therapist', accent: '#80E7E6', shade: '#44CAD1' }, { file: 'park-ranger', accent: '#B8E9A5', shade: '#85CF6F' }],
  [{ file: 'gallery', accent: '#FFACAC', shade: '#F6828D' }, { file: 'ferry', accent: '#A7C0FF', shade: '#799AFF' }],
];

export function nextPortraitPair() {
  const key = 'swiftshift-welcome-pair';
  let index = 0;
  try {
    const last = sessionStorage.getItem(key);
    if (last !== null && pairs[Number(last)]) index = (Number(last) + 1) % pairs.length;
    sessionStorage.setItem(key, String(index));
  } catch { /* Storage is optional for a first visit. */ }
  return pairs[index];
}
