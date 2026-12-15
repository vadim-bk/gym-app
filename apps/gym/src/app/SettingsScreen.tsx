import { parseProgramFile } from "../import/import-program.js";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useAppDeps } from "./AppDeps.js";
import { CloudLines } from "./CloudLines.js";
import { usePhoneData } from "./usePhoneData.js";

type SettingsScreenProps = {
  onBack: () => void;
  onImported: () => void;
};

export function SettingsScreen({ onBack, onImported }: SettingsScreenProps) {
  const { store, now, sync } = useAppDeps();
  const { data, refresh } = usePhoneData();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const draftRef = useRef("");
  const dirty = useRef(false);
  const chain = useRef(Promise.resolve());
  const [error, setError] = useState<string | null>(null);
  const [keyDraft, setKeyDraft] = useState("");

  useEffect(() => {
    if (dirty.current) return;
    const stored = data?.deviceKey ?? "";
    draftRef.current = stored;
    setKeyDraft(stored);
  }, [data?.deviceKey]);

  function onDraftChange(value: string) {
    dirty.current = true;
    draftRef.current = value;
    setKeyDraft(value);
  }

  function commitKey(): Promise<void> {
    const run = chain.current.then(async () => {
      const next = draftRef.current.trim();
      const stored = (await store.read()).deviceKey ?? "";
      if (next === stored) return;
      await sync.saveDeviceKey(next);
      dirty.current = false;
      draftRef.current = next;
      setKeyDraft(next);
      await refresh();
    });
    chain.current = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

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
        <button
          type="button"
          className="link-button"
          onClick={() => {
            void commitKey().then(onBack);
          }}
        >
          Назад
        </button>
        <h1>Налаштування</h1>
      </header>
      {data !== null ? <CloudLines data={data} now={now()} /> : null}
      <label className="settings-key">
        Ключ
        <input
          value={keyDraft}
          onChange={(event) => onDraftChange(event.target.value)}
          onBlur={() => {
            void commitKey();
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
        />
      </label>
      <button type="button" className="primary-button" onClick={() => void sync.shareFile()}>
        Зберегти файл
      </button>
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
