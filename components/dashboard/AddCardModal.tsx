"use client";

import { useRef, useState } from "react";
import type { AccountCardDetails } from "@/components/dashboard/AccountCard";
import { CardForm, cardColors, formatExpiry, type CardFormErrors, type CardFormValues } from "@/components/dashboard/CardForm";
import { Alert, Button, ModalBody, ModalCancel, ModalFooter, ModalHeader } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { isValidFutureExpiry } from "@/lib/card-format";

type AddCardModalProps = {
  open: boolean;
  onClose: () => void;
  onSave: (details: AccountCardDetails, idempotencyKey: string) => Promise<boolean>;
};

type FormValues = CardFormValues;
type FormErrors = CardFormErrors;

const initialValues: FormValues = {
  accountName: "",
  cardNumber: "",
  holder: "",
  expiry: "",
};

export default function AddCardModal({
  open,
  onClose,
  onSave,
}: AddCardModalProps) {
  const [selectedColor, setSelectedColor] = useState(cardColors[0].value);
  const [values, setValues] = useState<FormValues>(initialValues);
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState("");
  const [saving, setSaving] = useState(false);
  const idempotencyKey = useRef<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  if (!open) return null;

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

  function validate() {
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
    }
    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (!validate()) return;

    idempotencyKey.current ??= `wallet-${crypto.randomUUID()}`;
    setSaving(true);
    setSubmitError("");
    try {
      const saved = await onSave(
        { ...values, color: selectedColor },
        idempotencyKey.current,
      );
      if (saved) {
        setValues(initialValues);
        setErrors({});
        idempotencyKey.current = null;
      } else {
        setSubmitError("Die Kasse konnte nicht gespeichert werden.");
      }
    } catch {
      setSubmitError("Die Kasse konnte nicht gespeichert werden.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog label="Kasse hinzufügen" onClose={() => { if (!saving) onClose(); }}>
      <ModalHeader title="Kasse hinzufügen" closeDisabled={saving} />
      <form ref={formRef} onSubmit={handleSubmit} noValidate>
        <ModalBody className="ui-form">
          <CardForm
            values={values}
            errors={errors}
            color={selectedColor}
            nameLimit={26}
            fallbackName="Neue Kasse"
            onColor={setSelectedColor}
            onValue={updateValue}
            onExpiry={handleExpiryChange}
          />
          {submitError ? <Alert tone="danger">{submitError}</Alert> : null}
        </ModalBody>
        <ModalFooter>
            <ModalCancel disabled={saving} />
            <Button type="submit" variant="primary" disabled={saving} aria-busy={saving}>
              {saving ? "Kasse wird gespeichert …" : "Kasse hinzufügen"}
            </Button>
        </ModalFooter>
      </form>
    </Dialog>
  );
}
