import type { LogDocument } from "@gym/core";
import type { PhoneData } from "../storage/types.js";
import { formatLogDate } from "../workout/model.js";
import { useAppDeps } from "./AppDeps.js";
import { CloudLines } from "./CloudLines.js";

type PastRow = {
  id: string;
  dateLabel: string;
  workoutLabel: string;
};

function workoutLabel(data: PhoneData, record: LogDocument): string {
  const program = data.programs.find((item) => item.id === record.programId);
  const workout = program?.workouts.find((item) => item.id === record.workoutId);
  if (workout === undefined) return record.workoutId;
  return `Тренування ${workout.label}`;
}

export function pastRows(data: PhoneData): PastRow[] {
  return data.log
    .map((record, index) => ({ record, index }))
    .sort((a, b) => {
      const byDate = b.record.date.localeCompare(a.record.date);
      if (byDate !== 0) return byDate;
      return b.index - a.index;
    })
    .map(({ record }) => ({
      id: record.id,
      dateLabel: formatLogDate(record.date),
      workoutLabel: workoutLabel(data, record),
    }));
}

type PastWorkoutsScreenProps = {
  data: PhoneData;
  onBack: () => void;
  onOpen: (recordId: string) => void;
};

export function PastWorkoutsScreen({ data, onBack, onOpen }: PastWorkoutsScreenProps) {
  const { now } = useAppDeps();
  const rows = pastRows(data);

  return (
    <main className="screen">
      <header className="screen-header">
        <button type="button" className="link-button" onClick={onBack}>
          Назад
        </button>
        <h1 className="past-heading">Минулі Тренування</h1>
      </header>
      <CloudLines data={data} now={now()} />
      <ul className="past-list">
        {rows.map((row) => (
          <li key={row.id}>
            <button type="button" aria-label={`${row.dateLabel} ${row.workoutLabel}`} onClick={() => onOpen(row.id)}>
              <span>{row.dateLabel}</span>
              <span>{row.workoutLabel}</span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}
