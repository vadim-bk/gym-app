import { parseProgramFile } from "../import/import-program.js";
import { useRef, useState, type ChangeEvent } from "react";
import { useAppDeps } from "./AppDeps.js";
import { usePhoneData } from "./usePhoneData.js";

type SettingsScreenProps = {
  onBack: () => void;
  onImported: () => void;
};

export function SettingsScreen({ onBack, onImported }: SettingsScreenProps) {
  const { store } = useAppDeps();
  const { refresh } = usePhoneData();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  async function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file === undefined) return;

    const text = await file.text();
    const result = parseProgramFile(text);
    if (!result.ok) {
      setError(result.message);
      return;
    }

    setError(null);
    await store.importProgram(result.program);
    await refresh();
    onImported();
  }

  return (
    <main className="screen">
      <header className="screen-header">
        <button type="button" className="link-button" onClick={onBack}>
          Назад
        </button>
        <h1>Налаштування</h1>
      </header>
      <button type="button" className="primary-button" onClick={() => fileInputRef.current?.click()}>
        Відкрити файл
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(event) => void onFileChange(event)}
      />
      {error !== null ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
    </main>
  );
}