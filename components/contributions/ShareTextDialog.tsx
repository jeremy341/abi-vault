"use client";

import { Copy, Share2 } from "lucide-react";
import { useRef, useState } from "react";
import { Alert, Button, Field, ModalBody, ModalCancel, ModalFooter, ModalHeader, Tabs } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";

export type ShareVariant = { value: string; label: string; text: string; note?: string };

/**
 * Shows a prepared text before it leaves the app: it can be edited, copied or handed to the
 * share sheet of the device. Nothing is sent by Abi Vault itself.
 */
export function ShareTextDialog({ title, description, variants, onClose }: {
  title: string;
  description?: string;
  variants: ReadonlyArray<ShareVariant>;
  onClose: () => void;
}) {
  const [variant, setVariant] = useState(variants[0]?.value ?? "");
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const current = variants.find((item) => item.value === variant) ?? variants[0];
  const text = edits[current?.value ?? ""] ?? current?.text ?? "";
  /* Only rendered after a tap, so the device can be asked directly. */
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setMessage({ tone: "success", text: "Kopiert. Füge den Text in deinem Chat oder in einer Mail ein." });
    } catch {
      area.current?.select();
      setMessage({ tone: "danger", text: "Kopieren ist hier nicht erlaubt. Der Text ist markiert, kopiere ihn von Hand." });
    }
  }

  async function share() {
    try {
      await navigator.share({ text });
      setMessage(null);
    } catch (error) {
      /* Closing the share sheet is not a failure. */
      if (error instanceof DOMException && error.name === "AbortError") return;
      setMessage({ tone: "danger", text: "Teilen hat nicht geklappt. Kopiere den Text stattdessen." });
    }
  }

  return (
    <Dialog label={title} onClose={onClose}>
      <ModalHeader title={title} description={description} />
      <ModalBody className="ui-form">
        {variants.length > 1 ? (
          <Tabs label="Fassung" value={current.value} onChange={(value) => { setVariant(value); setMessage(null); }} items={variants.map(({ value, label }) => ({ value, label }))} />
        ) : null}
        <Field label="Text" hint={current?.note ?? "Du kannst den Text vorher ändern. Abi Vault verschickt nichts selbst."}>
          <textarea
            ref={area}
            className="ui-input"
            value={text}
            rows={10}
            onChange={(event) => { setEdits((value) => ({ ...value, [current.value]: event.target.value })); setMessage(null); }}
          />
        </Field>
        {message ? <Alert tone={message.tone}>{message.text}</Alert> : null}
      </ModalBody>
      <ModalFooter>
        <ModalCancel>Schließen</ModalCancel>
        {canShare ? <Button onClick={() => { void share(); }} disabled={!text.trim()}><Share2 aria-hidden="true" /> Teilen</Button> : null}
        <Button variant="primary" onClick={() => { void copy(); }} disabled={!text.trim()}><Copy aria-hidden="true" /> Kopieren</Button>
      </ModalFooter>
    </Dialog>
  );
}
