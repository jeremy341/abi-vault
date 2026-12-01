"use client";

import { FileText, Upload, X } from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";
import { Button, Tile } from "@/components/kit";

const TYPES = ["application/pdf", "image/jpeg", "image/png"];


/** Choose a photo or file for a receipt. On a phone the system offers the camera. */
export function ReceiptPicker({ file, onChange, disabled, maxMiB = 5 }: { file: File | null; onChange: (file: File | null) => void; disabled?: boolean; maxMiB?: number }) {
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState("");

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const next = event.target.files?.[0] ?? null;
    /* The same file can be chosen again after removing it. */
    event.target.value = "";
    if (!next) return;
    if (!TYPES.includes(next.type)) return setProblem("Nur PDF, JPG oder PNG.");
    if (next.size > maxMiB * 1024 * 1024) return setProblem(`Die Datei ist größer als ${maxMiB} MB.`);
    setProblem("");
    onChange(next);
  }

  return (
    <div className="ui-field">
      <input ref={input} type="file" accept=".pdf,image/jpeg,image/png" hidden onChange={choose} />
      {file ? (
        <div className="ui-file">
          <Tile><FileText /></Tile>
          <span className="ui-row-text">
            <span className="ui-row-title">{file.name}</span>
            <span className="ui-row-sub">{file.type === "application/pdf" ? "PDF-Dokument" : "Bilddatei"}</span>
          </span>
          <Button variant="ghost" size="sm" iconOnly onClick={() => onChange(null)} disabled={disabled} aria-label="Ausgewählte Datei entfernen"><X aria-hidden="true" /></Button>
        </div>
      ) : (
        <button type="button" className="ui-dropzone" onClick={() => input.current?.click()} disabled={disabled}>
          <Upload aria-hidden="true" />
          <b>Foto oder Datei wählen</b>
          <span>PDF, JPG oder PNG bis {maxMiB} MB</span>
        </button>
      )}
      {problem ? <span className="ui-error-text" role="alert">{problem}</span> : null}
    </div>
  );
}
