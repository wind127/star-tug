// Hand-lettered logotype and vector pictograms. No emoji or network fonts.
const marks = {
  ring: '<ellipse cx="12" cy="12" rx="10" ry="8" fill="#ff5985" stroke="#692956" stroke-width="1.6"/><ellipse cx="12" cy="12" rx="5.5" ry="3.8" fill="#186787" stroke="white" stroke-width="1.5"/><path d="M5 9q2-3 6-3" stroke="#ffebdb" stroke-width="1.7"/>',
  magnet:
    '<path d="M3 4h6v9a3 3 0 0 0 6 0V4h6v9a9 9 0 1 1-18 0Z" fill="#ff6386" stroke="#0b3657" stroke-width="1.6"/><path d="M4 6h4m8 0h4" stroke="white" stroke-width="2.5"/>',
  arrow: '<path d="m3 8 8 0V3l10 9-10 9v-5H3Z" stroke-width="1.7" fill="#ffda40"/>',
  play: '<path fill="currentColor" stroke="none" d="M6 4.7q0-2.5 2.6-1L21 10.4q2.3 1.5 0 3L8.6 20.6Q6 22 6 19Z"/>',
  pause: '<path stroke-width="5.3" d="M7.7 5v14M16.3 5v14"/>',
  help: '<path stroke-width="3" d="M7 8a5 5 0 1 1 8.3 3.6Q12 13.6 12 15m0 4v.25"/>',
  sound: '<path fill="currentColor" d="M3 9v6h4l5 4V5L7 9Z"/><path d="M16 9q2.5 3 0 6m2.8-9q5.2 6 0 12"/>',
  quiet: '<path fill="currentColor" d="M3 9v6h4l5 4V5L7 9Z"/><path d="m16.5 9.5 5 5m0-5-5 5"/>',
  invite: '<circle cx="9" cy="8" r="4"/><path d="M2 20q0-6 7-6t7 6M19 7v6m-3-3h6"/>',
  close: '<path d="M5 5 19 19M19 5 5 19"/>',
  clock: '<circle cx="12" cy="13.5" r="8.4"/><path d="M10 2h4M12 9v5l3 1.8M18.5 6.5l1.8-1.8"/>',
  bolt: '<path fill="#ffed68" stroke="#173c62" stroke-width="1.5" d="M11 1h8l-5.3 8.5h6L7 23l2.7-10H4Z"/>',
  goal: '<path d="M3 21q2-2 4-1t5 0q3-1.2 5 0t4 0M8 17l1-8h6l1 8M7 9h10l-1-4H8Z" fill="#fff"/><path d="M9 14h6M6 5l6-3 6 3Z" fill="#ff7d32"/>',
  star: '<path stroke="#b56517" stroke-width="1.2" fill="#ffcc2d" d="M10.3 3.3q1.7-3 3.4 0l2.2 4.2 4.5.7q3.4.5 1 3l-3.3 3.5.6 4.9q.4 3-2.6 1.6L12 19l-4.2 2.2q-3 1.4-2.6-1.6l.7-4.9-3.4-3.5q-2.3-2.5 1-3l4.6-.7Z"/><path stroke-width="1.6" stroke="#fff7ad" d="M5 10.4l4-.7 2.6-5"/><path stroke-width="1.9" d="M9 12v1m6-1v1"/><path stroke-width="1" d="M11 14q1 1.6 2 0"/>',
  shark:
    '<path d="M3 16Q4 10 10 8L9 3q4 0 7 5 4 2 5 8-9 8-18 0Z" fill="#7da7fa" stroke-width="1.6"/><path d="m6 12 2 1m10-1-2 1M7 16h10q-5 6-10 0Z" stroke-width="1.6" fill="white"/>',
  shield:
    '<path d="m12 2 9 3q0 12-9 17Q3 17 3 5Z" fill="#39dec6" stroke-width="1.6"/><path d="m8 11 3 3 5-5" stroke="white" stroke-width="2.5"/>',
  swirl:
    '<path d="M11 12q1-2 3-.3 2 3-2.5 4C6 17 4 9 9 6q6-4 11 2 5 9-6 13M4 19Q-1 12 5 5" stroke="#8460dc" stroke-width="3"/>',
  back: '<path d="M4 11h10a6 6 0 010 12H9M9 5l-6 6 6 6"/>',
}
export const icon = (key) =>
  '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round">' +
  marks[key] +
  '</svg>'
const cat = 'M7 24H26V76H7ZM40 21H94M54 9V33M80 9V33M42 45H91V91H42ZM42 68H91M66 46V91'
const lettering = [
  [cat, 22, 31, -8],
  [cat, 126, 19, -3],
  [
    'M8 29H34M23 8V83Q23 94 11 89M7 65L34 52M43 19H94M55 8V28M80 8V28M42 50V40H94V50M45 61H87L85 82Q84 93 71 89M64 50Q63 80 42 91',
    232,
    14,
    -1,
  ],
  ['M21 7H79V42H21ZM23 24H77M21 53L10 69M24 59H86M22 75H81M9 92H94M51 51V91', 338, 14, 3],
  ['M20 10H78V38H20ZM6 54H94M29 55L23 72H82L79 83Q77 95 53 90', 443, 24, 7],
]
const outline = (line, w, color, dx = 0, dy = 0) =>
  '<path d="' +
  line +
  '" transform="translate(' +
  dx +
  ' ' +
  dy +
  ')" stroke-width="' +
  w +
  '" stroke="' +
  color +
  '"/>'
export function logo() {
  let result =
    '<svg viewBox="-6 0 584 163" role="img" aria-label="喵喵捞星号" fill="none" stroke-linejoin="round" stroke-linecap="round">'
  const letters = (w, c, dy = 0) =>
    lettering
      .map(
        ([d, x, y, a], i) =>
          '<g transform="translate(' +
          x +
          ' ' +
          y +
          ') rotate(' +
          a +
          ' 50 50)">' +
          outline(d, i === 3 && w < 20 ? w - 1.9 : w, typeof c === 'string' ? c : c[i], 0, dy) +
          '</g>',
      )
      .join('')
  result +=
    letters(36, '#edffff', 10) +
    letters(30, '#0b375a', 11) +
    letters(31, '#0b375a', 0) +
    letters(21, '#18567c', 3)
  result += letters(12.6, ['#91efff', '#91efff', '#ff9631', '#ff9631', '#ff9631'], 3.4)
  result += letters(12.6, ['#fffdf0', '#fffdf0', '#ffdc42', '#ffdc42', '#ffdc42'])
  result +=
    '<path d="M21 45 10 26l19 6M95 20l17-9-2 19" stroke="#123b5b" fill="#ffac71" stroke-width="5"/><path d="M559 13q-2 17-15 20 13 3 15 21 3-18 16-21-13-3-16-20Z" fill="#ffde38" stroke="#163d60" stroke-width="4"/><path d="M140 143q27 10 52-2 23-11 48-2t52 0q25-9 52 2t54-3" stroke="#edffff" stroke-width="7"/></svg>'
  return result
}
