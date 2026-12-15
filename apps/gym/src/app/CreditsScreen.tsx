import { CHANGED_DRAWINGS } from "../schematics/frames.js";

const CREDIT_LINE = "Малюнки: Everkinetic, CC BY-SA 4.0";

export function CreditLine({ onOpen }: { onOpen: () => void }) {
  return (
    <button type="button" className="credit-line" onClick={onOpen}>
      {CREDIT_LINE}
    </button>
  );
}

export function CreditsScreen({ onBack }: { onBack: () => void }) {
  return (
    <main className="screen credits-page">
      <header className="screen-header">
        <button type="button" className="link-button" onClick={onBack}>
          Назад
        </button>
        <h1>Малюнки</h1>
      </header>
      <p>
        Джерело:{" "}
        <a href="https://github.com/everkinetic/data" target="_blank" rel="noreferrer">
          Everkinetic
        </a>
      </p>
      <p>
        Ліцензія:{" "}
        <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">
          CC BY-SA 4.0
        </a>
      </p>
      <p>
        Малюнок «Barbell-rear-delt-row», який зберігає wger:{" "}
        <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noreferrer">
          CC BY-SA 3.0
        </a>
      </p>
      <h2 id="changed-drawings">Змінені малюнки</h2>
      <ul aria-labelledby="changed-drawings">
        {CHANGED_DRAWINGS.map((name) => (
          <li key={name}>{name}</li>
        ))}
      </ul>
    </main>
  );
}
