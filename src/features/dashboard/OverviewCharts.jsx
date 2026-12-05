import { useState } from 'react'

const number = new Intl.NumberFormat('en-AE')
const monthText = new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric', timeZone: 'UTC' })

export function displayNumber(value) {
  return value == null ? '—' : number.format(value)
}

export function chartMonths(month, period) {
  const [year, end] = month.split('-').map(Number)
  const count = period === 'year' ? end : Number(period)
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(year, end - count + index, 1))
    return { key: date.toISOString().slice(0, 7), label: monthText.format(date) }
  })
}

export const invoiceSeries = [{ key: 'AR', name: 'Sent', color: 'var(--primary)' }, { key: 'AP', name: 'Received', color: 'var(--focus)' }]
export const reportingSeries = [{ key: 'Confirmed', name: 'Confirmed', color: 'var(--primary)' }, { key: 'Reported', name: 'Reported', color: 'var(--focus)' }, { key: 'Rejected', name: 'Rejected', color: 'var(--muted)' }]
export const tenantSeries = [{ key: 'total', name: 'Total tenants', color: 'var(--accent)' }]

function Legend({ series }) {
  return <ul className="overview-legend">{series.map(({ key, color, name }) => <li key={key}><i style={{ background: color }} aria-hidden="true" />{name}</li>)}</ul>
}

export function TrendChart({ title, months, series, type, compact = false, legend = true }) {
  const [activeMonth, setActiveMonth] = useState(null)
  const active = months.findIndex(month => month.key === activeMonth)
  const maxValue = Math.max(0, ...months.flatMap(month => series.map(({ key }) => month[key] ?? 0)))
  const step = Math.max(1, Math.ceil(maxValue / 4))
  const limit = step * 4
  const width = 480
  const height = 180
  const band = width / months.length
  const x = index => (index + 0.5) * band
  const y = value => height - value / limit * height
  const barWidth = Math.min(26, band / 3)
  const description = month => month.label + ' — ' + series.map(({ key, name }) => name + ' ' + displayNumber(month[key] ?? 0)).join(', ')

  return <>
    <div className={'overview-chart' + (compact ? ' overview-chart-compact' : '')} aria-label={title} role="group">
      <div className="overview-chart-axis" aria-hidden="true">{[4, 3, 2, 1, 0].map(tick => <span key={tick}>{displayNumber(tick * step)}</span>)}</div>
      <div className="overview-plot">
        <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
          {[0, 1, 2, 3, 4].map(tick => <line key={tick} x1="0" x2={width} y1={y(tick * step)} y2={y(tick * step)} className="overview-gridline" />)}
          {type === 'bar' ? months.flatMap((month, index) => series.map(({ key, color }, offset) => {
            const top = y(month[key] ?? 0)
            return <rect key={month.key + key} x={x(index) + (offset - 1) * barWidth + 1} y={Math.min(height - 1, top)} width={barWidth - 2} height={Math.max(1, height - top)} rx="2" fill={color} />
          })) : series.map(({ key, color }) => {
            const points = months.map((month, index) => [x(index), y(month[key] ?? 0)])
            const line = points.map(point => point.join(',')).join(' ')
            return <g key={key}>
              {type === 'area' && <polygon points={points[0][0] + ',' + height + ' ' + line + ' ' + points.at(-1)[0] + ',' + height} fill={color} fillOpacity=".14" />}
              <polyline points={line} stroke={color} strokeWidth="2" fill="none" vectorEffect="non-scaling-stroke" />
              {points.map(([cx, cy], index) => <circle key={months[index].key} cx={cx} cy={Math.min(height - 3, Math.max(3, cy))} r="3" fill={color} />)}
            </g>
          })}
        </svg>
        {!maxValue && <p className="overview-chart-empty">No data yet.</p>}
        <div className="overview-chart-targets" style={{ '--months': months.length }}>{months.map(month =>
          <button key={month.key} type="button" aria-label={description(month)}
            onPointerEnter={() => setActiveMonth(month.key)} onPointerLeave={() => setActiveMonth(null)}
            onFocus={() => setActiveMonth(month.key)} onBlur={() => setActiveMonth(null)}
            onClick={() => setActiveMonth(month.key)} onKeyDown={event => { if (event.key === 'Escape') setActiveMonth(null) }} />
        )}</div>
        {active >= 0 && <div role="tooltip" className="overview-tooltip" style={{ '--tooltip-x': (active + .5) / months.length * 100 + '%' }}>{description(months[active])}</div>}
      </div>
      <div className="overview-chart-labels" style={{ '--months': months.length }} aria-hidden="true">{months.map((month, index) => <span key={month.key} className={index % 2 ? 'overview-alternate-month' : ''}>{month.label.split(' ')[0]}</span>)}</div>
    </div>
    {legend && <Legend series={series} />}
  </>
}

export function SubscriptionChart({ plans, total }) {
  const [active, setActive] = useState(null)
  const circumference = 2 * Math.PI * 75
  return <div className="overview-subscription-chart">
    <div className="overview-donut">
      <svg viewBox="0 0 180 180" role="group" aria-label="Active subscriptions by plan">
        <circle cx="90" cy="90" r="75" fill="none" stroke="var(--border)" strokeWidth="20" />
        {plans.filter(plan => plan.count > 0).map(plan => {
          const start = plans.slice(0, plans.indexOf(plan)).reduce((sum, item) => sum + item.count, 0)
          const description = plan.name + ' — ' + displayNumber(plan.count) + ' (' + Math.round(plan.count / total * 100) + '%)'
          return <circle key={plan.key} cx="90" cy="90" r="75" fill="none" stroke={plan.color} strokeWidth="20"
            strokeDasharray={circumference * plan.count / total + ' ' + circumference} strokeDashoffset={-circumference * start / total}
            transform="rotate(-90 90 90)" tabIndex={0} aria-label={description}
            onPointerEnter={() => setActive(description)} onPointerLeave={() => setActive(null)}
            onFocus={() => setActive(description)} onBlur={() => setActive(null)}
            onKeyDown={event => { if (event.key === 'Escape') setActive(null) }} />
        })}
      </svg>
      <span><strong>{displayNumber(total)}</strong>{!total ? 'No data yet.' : 'Active subscriptions'}</span>
      {active && <div className="overview-tooltip" role="tooltip">{active}</div>}
    </div>
    <Legend series={plans} />
  </div>
}

