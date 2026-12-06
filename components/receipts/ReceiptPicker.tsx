"use client";

import { Camera, FileText, Upload, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { Button, Tile } from "@/components/kit";
import { Dialog, DialogCloseButton } from "@/components/ui/dialog";
import { prepareReceiptFile } from "./prepare-file";
import { useTouchDevice } from "./use-touch-device";

/** Choose a photo or file for a receipt. On a touch device the camera is one tap away. */
export function ReceiptPicker({ file, onChange, disabled, maxMiB = 5 }: { file: File | null; onChange: (file: File | null) => void; disabled?: boolean; maxMiB?: number }) {
  const files = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const touch = useTouchDevice();
  const [problem, setProblem] = useState("");
  const [note, setNote] = useState("");
  const [preparing, setPreparing] = useState(false);
  const [enlarged, setEnlarged] = useState(false);
  const previewUrl = useMemo(() => (file?.type.startsWith("image/") ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const next = event.target.files?.[0] ?? null;
    /* The same file can be chosen again after removing it. */
    event.target.value = "";
    if (!next) return;
    setProblem("");
    setNote("");
    setPreparing(true);
    const prepared = await prepareReceiptFile(next, maxMiB);
    setPreparing(false);
    if (!prepared.ok) return setProblem(prepared.error);
    if (prepared.shrunk) setNote(`Das Foto wurde auf unter ${maxMiB} MB verkleinert.`);
    onChange(prepared.file);
  }

  const busy = disabled || preparing;

  return (
    <div className="ui-field">
      <input ref={files} type="file" accept=".pdf,image/jpeg,image/png" hidden onChange={choose} />
      <input ref={camera} type="file" accept="image/jpeg,image/png" capture="environment" hidden onChange={choose} />
      {file ? (
        <div className="ui-file">
          {previewUrl ? (
            <button type="button" className="ui-file-thumb" onClick={() => setEnlarged(true)} aria-label={`Vorschau von ${file.name} öffnen`}>
              <Image unoptimized width={96} height={96} src={previewUrl} alt="" />
            </button>
          ) : <Tile><FileText /></Tile>}
          <span className="ui-row-text">
            <span className="ui-row-title">{file.name}</span>
            <span className="ui-row-sub">{file.type === "application/pdf" ? "PDF-Dokument" : "Bilddatei"}</span>
          </span>
          <Button variant="ghost" size="sm" iconOnly onClick={() => { setNote(""); onChange(null); }} disabled={busy} aria-label="Ausgewählte Datei entfernen"><X aria-hidden="true" /></Button>
        </div>
      ) : touch ? (
        <div className="receipt-capture">
          <button type="button" className="ui-dropzone" onClick={() => camera.current?.click()} disabled={busy}>
            <Camera aria-hidden="true" />
            <b>Foto aufnehmen</b>
          </button>
          <button type="button" className="ui-dropzone" onClick={() => files.current?.click()} disabled={busy}>
            <Upload aria-hidden="true" />
            <b>Datei wählen</b>
          </button>
        </div>
      ) : (
        <button type="button" className="ui-dropzone" onClick={() => files.current?.click()} disabled={busy}>
          <Upload aria-hidden="true" />
          <b>Foto oder Datei wählen</b>
          <span>PDF, JPG oder PNG bis {maxMiB} MB</span>
        </button>
      )}
      {touch && !file ? <span className="ui-hint">PDF, JPG oder PNG bis {maxMiB} MB</span> : null}
      {preparing ? <span className="ui-hint" role="status">Foto wird vorbereitet …</span> : null}
      {note && file ? <span className="ui-hint" role="status">{note}</span> : null}
      {problem ? <span className="ui-error-text" role="alert">{problem}</span> : null}
      {enlarged && file && previewUrl ? (
        <Dialog
          label={`Vollansicht von ${file.name}`}
          overlayClassName="finance-receipt-preview"
          dialogClassName="finance-receipt-preview-panel"
          onClose={() => setEnlarged(false)}
        >
          <DialogCloseButton className="ui-lightbox-close" aria-label="Vorschau schließen">
            <X aria-hidden="true" />
          </DialogCloseButton>
          <Image unoptimized width={1600} height={1200} src={previewUrl} alt={`Vollansicht von ${file.name}`} />
        </Dialog>
      ) : null}
    </div>
  );
}
