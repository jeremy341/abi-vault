"use client";

import { useRef, useState } from "react";
import type { AccountCardDetails } from "@/components/dashboard/AccountCard";
import { CardForm, cardColors, formatExpiry, type CardFormErrors, type CardFormValues } from "@/components/dashboard/CardForm";
import { Alert, Button, ModalBody, ModalCancel, ModalFooter, ModalHeader } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { isValidFutureExpiry } from "@/lib/card-format";

type EditCardModalProps = {
  open: boolean;
  card: Partial<AccountCardDetails> | null;
  onClose: () => void;
  onSave: (details: AccountCardDetails) => Promise<boolean>;
  onDelete: () => void;
};

type FormValues = CardFormValues;
type FormErrors = CardFormErrors;

export default function EditCardModal({
  open,
  card,
  onClose,
  onSave,
  onDelete,
}: EditCardModalProps) {
  const [selectedColor, setSelectedColor] = useState(
    card?.color ?? cardColors[0].value,
  );
  const [values, setValues] = useState<FormValues>({
    accountName: card?.accountName ?? "",
    cardNumber: card?.cardNumber ?? "",
    holder: card?.holder ?? "",
    expiry: card?.expiry ?? "",
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  if (!open || !card) return null;

  function updateValue(field: keyof FormValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function handleExpiryChange(value: string) {
    const digits = value.replace(/\D/g, "").slice(0, 4);
    const month = digits.slice(0, 2);
    const invalidMonth =
      (digits.length > 0 && !["0", "1"].includes(digits[0])) ||
      (month.length === 2 && (month === "00" || Number(month) > 12));
    const next = formatExpiry(value);

    updateValue("expiry", next);
    if (invalidMonth || (next.length === 5 && !isValidFutureExpiry(next))) {
      setErrors((current) => ({
        ...current,
        expiry: "Ungültiges Ablaufdatum.",
      }));
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const nextErrors: FormErrors = {};

    if (!values.accountName.trim()) {
      nextErrors.accountName = "Bitte einen Kassennamen eingeben.";
    }
    if (values.cardNumber.replace(/\D/g, "").length !== 16) {
      nextErrors.cardNumber = "Die Kartennummer muss 16 Ziffern enthalten.";
    }
    if (!values.holder.trim()) {
      nextErrors.holder = "Bitte den Karteninhaber eingeben.";
    }
    if (!isValidFutureExpiry(values.expiry)) {
      nextErrors.expiry = "Ungültiges Ablaufdatum.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      window.requestAnimationFrame(() => {
        formRef.current
          ?.querySelector<HTMLElement>('[aria-invalid="true"]')
          ?.focus();
      });
      return;
    }

    setSaving(true);
    setSubmitError("");
    try {
      const saved = await onSave({ ...values, color: selectedColor });
      if (!saved) setSubmitError("Die Kasse konnte nicht gespeichert werden.");
    } catch {
      setSubmitError("Die Kasse konnte nicht gespeichert werden.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog label="Karte bearbeiten" onClose={() => { if (!saving) onClose(); }}>
      <ModalHeader title="Karte bearbeiten" closeDisabled={saving} />
      <form ref={formRef} onSubmit={handleSubmit} noValidate>
        <ModalBody className="ui-form">
          <CardForm
            values={values}
            errors={errors}
            color={selectedColor}
            nameLimit={20}
            fallbackName="Kasse"
            onColor={setSelectedColor}
            onValue={updateValue}
            onExpiry={handleExpiryChange}
          />
          {submitError ? <Alert tone="danger">{submitError}</Alert> : null}
        </ModalBody>
        <ModalFooter>
            <Button variant="danger" data-push="start" onClick={onDelete} disabled={saving}>Kasse archivieren</Button>
            <ModalCancel disabled={saving} />
            <Button type="submit" variant="primary" disabled={saving} aria-busy={saving}>
              {saving ? "Wird gespeichert …" : "Änderungen speichern"}
            </Button>
        </ModalFooter>
      </form>
    </Dialog>
  );
}
