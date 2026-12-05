import { addMonths, format, parseISO } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { calendarWeeks, dateLabel, weekdays } from '../../lib/dates';
import { Button } from '../ui/button';

export function MonthControl({
  month,
  change,
  label,
}: {
  month: string;
  change: (month: string) => void;
  label: string;
}) {
  const adjust = (offset: number) =>
    change(format(addMonths(parseISO(month + '-01'), offset), 'yyyy-MM'));
  return (
    <div className="wrap month-control">
      <Button size="icon" aria-label="Previous month" onClick={() => adjust(-1)}>
        <ChevronLeft size={16} />
      </Button>
      <input
        type="month"
        aria-label={label}
        value={month}
        onChange={(event) => {
          if (event.target.value) change(event.target.value);
        }}
      />
      <Button size="icon" aria-label="Next month" onClick={() => adjust(1)}>
        <ChevronRight size={16} />
      </Button>
    </div>
  );
}
export function MonthCalendar({
  month,
  today,
  selected,
  firstDay,
  marks,
  badge,
  onPick,
  max,
  label,
}: {
  month: string;
  today: string;
  selected?: string;
  firstDay: number;
  marks: Record<string, number>;
  badge: string;
  onPick: (date: string) => void;
  max?: string;
  label: string;
}) {
  const dates = calendarWeeks(month, firstDay);
  return (
    <div className="calendar-grid" role="group" aria-label={label}>
      {Array.from({ length: 7 }, (_, index) => {
        const day = weekdays[(firstDay + index) % 7];
        return (
          <div key={day} className="calendar-label" aria-label={day}>
            {day.slice(0, 3)}
          </div>
        );
      })}
      {dates.map((date) => {
        const count = marks[date];
        const tag = dateLabel(date, 'EEEE, MMMM d, yyyy') + (count ? ', ' + count + ' ' + badge : '');
        return (
          <button
            key={date}
            type="button"
            className={
              'calendar-day' + (date.startsWith(month) ? '' : ' outside') + (count ? ' marked' : '')
            }
            aria-current={date === today ? 'date' : undefined}
            aria-pressed={date === selected}
            aria-label={tag}
            disabled={Boolean(max && date > max)}
            onClick={() => onPick(date)}
          >
            <span>{Number(date.slice(8))}</span>
            {!!count && <i aria-hidden="true">{count > 1 ? count : '•'}</i>}
          </button>
        );
      })}
    </div>
  );
}
