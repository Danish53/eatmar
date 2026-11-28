import { invoiceCounts } from './data.js'

const day = 86_400_000
const timezone = 'Asia/Karachi'
const dateKeyFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' })
const dateLabelFormat = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' })

// Illustrative daily volumes for preview. The final point uses the existing Today fixture.
const previewTrend = [
  [248, 109], [317, 165], [290, 144], [303, 162], [255, 125], [134, 68], [142, 87],
  [305, 182], [363, 212], [320, 184], [370, 179], [280, 150], [164, 89], [173, 102],
  [349, 196], [390, 223], [318, 160], [418, 245], [336, 186], [162, 92], [196, 107],
  [342, 183], [392, 214], [361, 193], [450, 239], [379, 202], [195, 102], [225, 119],
  [382, 201],
]

export function dateKey(date) {
  return dateKeyFormat.format(date)
}

function dateNumber(key) {
  return Date.parse(key + 'T00:00:00Z')
}

function shift(key, offset) {
  return new Date(dateNumber(key) + offset * day).toISOString().slice(0, 10)
}

export const rangeOptions = [['today', 'Today'], ['week', '7 Days'], ['month', '30 Days'], ['custom', 'Custom']]

export function getRange(period, today, custom) {
  if (period === 'custom') return custom
  return { from: shift(today, { today: 0, week: -6, month: -29 }[period]), to: today }
}

export function hasValidRange({ from, to }) {
  return Boolean(from && to && from <= to)
}

export function rangeLabel(range) {
  if (!hasValidRange(range)) return 'Custom date range'
  const start = dateLabelFormat.format(dateNumber(range.from))
  return range.from === range.to ? start : start + ' – ' + dateLabelFormat.format(dateNumber(range.to))
}

export function invoiceTrend(range, today) {
  if (!hasValidRange(range)) return []
  const values = [...previewTrend, invoiceCounts.slice(0, 2).map(({ today: count }) => count)]
  const points = values.map(([sent, received], index) => ({
    date: shift(today, index - values.length + 1), sent, received,
  })).filter(({ date }) => date >= range.from && date <= range.to)

  const step = points.length > 14 ? Math.ceil(points.length / 7) : points.length > 8 ? 2 : 1
  const groups = []
  for (let index = 0; index < points.length; index += step) {
    const slice = points.slice(index, index + step)
    const from = slice[0].date
    const to = slice.at(-1).date
    groups.push({
      date: from, label: dateLabelFormat.format(dateNumber(from)), range: rangeLabel({ from, to }),
      sent: slice.reduce((sum, point) => sum + point.sent, 0),
      received: slice.reduce((sum, point) => sum + point.received, 0),
    })
  }
  return groups
}
