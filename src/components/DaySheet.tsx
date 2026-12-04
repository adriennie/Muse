import { format } from 'date-fns';
import { parseKey, weekKeyOf, weekNumber } from '../dates';
import { useSettings } from '../settings';
import { NoteField } from './Fields';
import { Sheet } from './Sheet';
import { TodoList } from './TodoList';
import { ChevronRight } from './icons';
import { DayPhotoField } from './DayPhoto';
import { MoodPicker } from './Mood';
import { DayHabits } from './Habits';
import { DayPlans } from './Plans';

export function DaySheet({ dateKey, onClose, onOpenWeek }: { dateKey: string; onClose: () => void; onOpenWeek: (wk: string) => void }) {
  const { weekStart: ws } = useSettings();
  const d = parseKey(dateKey);
  return (
    <Sheet
      title={
        <>
          {format(d, 'EEEE')} <span className="muted-title">{format(d, 'd MMMM')}</span>
        </>
      }
      onClose={onClose}
      footer={
        <button className="btn btn-link" onClick={() => onOpenWeek(weekKeyOf(d, ws))}>
          Open week {weekNumber(d, ws)} <ChevronRight width={16} height={16} />
        </button>
      }
    >
      <h3 className="label">Mood</h3>
      <MoodPicker day={dateKey} />
      <h3 className="label">To-do</h3>
      <TodoList scope="day" skey={dateKey} />
      <DayPlans day={dateKey} />
      <h3 className="label">Notes</h3>
      <NoteField id={`day:${dateKey}:note`} placeholder="Write something about this day…" minRows={3} className="lined" />
      <DayHabits day={dateKey} />
      <h3 className="label">Photo of the day</h3>
      <DayPhotoField dateKey={dateKey} />
    </Sheet>
  );
}
