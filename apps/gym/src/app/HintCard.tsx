import type { Exercise } from "@gym/core";
import { schematicFrames } from "../schematics/frames.js";

export function HintCard({ exercise, onClose }: { exercise: Exercise; onClose: () => void }) {
  const frames = exercise.schematic === undefined ? null : schematicFrames(exercise.schematic.pictureId);
  const titleId = "hint-card-title";

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="sheet hint-card"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id={titleId}>{exercise.name}</h2>
        {exercise.hint !== undefined ? <p>{exercise.hint}</p> : null}
        {frames !== null ? (
          <div className="schematic-frames">
            <img src={frames.start} alt={frames.end === null ? "Початок і кінець" : "Початок"} />
            {frames.end !== null ? <img src={frames.end} alt="Кінець" /> : null}
          </div>
        ) : null}
        {frames !== null && exercise.schematic?.caption !== undefined ? (
          <p className="schematic-caption">{exercise.schematic.caption}</p>
        ) : null}
        <button type="button" className="quiet-button" onClick={onClose}>
          Закрити
        </button>
      </div>
    </div>
  );
}
