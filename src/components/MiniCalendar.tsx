import { format, isSameMonth, isToday } from 'date-fns';
import { dayKey, monthMatrix, weekdayNames, weekKeyOf } from '../dates';
import { useSettings } from '../settings';

export function MiniCalendar({
  month,
  highlightWeek,
  onPickDay,
  onPickMonth
}: {
  month: Date;
  highlightWeek?: string;
  onPickDay?: (d: Date) => void;
  onPickMonth?: () => void;
}) {
  const { weekStart: ws } = useSettings();
  const weeks = monthMatrix(month, ws);
  return (
    <div className="mini-cal">
      <button type="button" className="mini-cal-title" onClick={onPickMonth} disabled={!onPickMonth}>
        {format(month, 'MMMM')}
      </button>
      <div className="mini-cal-grid">
        {weekdayNames(ws, 'narrow').map((n, i) => (
          <span key={i} className="mini-dow">
            {n}
          </span>
        ))}
        {weeks.map((w) => {
          const wk = weekKeyOf(w[0], ws);
          return w.map((d, i) => (
            <button
              type="button"
              key={dayKey(d)}
              className={[
                'mini-day',
                isSameMonth(d, month) ? '' : 'is-out',
                isToday(d) ? 'is-today' : '',
                highlightWeek === wk ? 'is-week' : '',
                highlightWeek === wk && i === 0 ? 'is-week-start' : '',
                highlightWeek === wk && i === 6 ? 'is-week-end' : ''
              ].join(' ')}
              onClick={() => onPickDay?.(d)}
              tabIndex={onPickDay ? 0 : -1}
              aria-label={format(d, 'EEEE d MMMM')}
            >
              {format(d, 'd')}
            </button>
          ));
        })}
      </div>
    </div>
  );
}
