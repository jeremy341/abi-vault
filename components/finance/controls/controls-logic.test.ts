import { describe, expect, it } from "vitest";
import { financeControlsSchema } from "@/features/finance/schemas/controls";
import {
  RECOMMENDED_CONTROLS,
  cashCountExample,
  describeChanges,
  changeSentence,
  describeValues,
  recommendedValues,
  euroInputFromMinor,
  formFromSettings,
  matchesRecommended,
  parseEuroInput,
  receiptExample,
  reminderExample,
  sameControls,
  toPayload,
  validateControls,
  type ControlsForm,
} from "./controls-logic";

const saved: ControlsForm = { ...RECOMMENDED_CONTROLS };
const nbsp = " ";

describe("amounts", () => {
  it("reads what a person types the way the database schema does", () => {
    expect(parseEuroInput("25")).toBe(BigInt(2500));
    expect(parseEuroInput(" 25,5 ")).toBe(BigInt(2550));
    expect(parseEuroInput("25.50")).toBe(BigInt(2550));
    expect(parseEuroInput("0")).toBe(BigInt(0));
    expect(parseEuroInput("")).toBeNull();
    expect(parseEuroInput("1.000,00")).toBeNull();
    expect(parseEuroInput("-5")).toBeNull();
    expect(parseEuroInput("25 €")).toBeNull();
  });

  it("writes stored cents back as the field shows them", () => {
    expect(euroInputFromMinor("2500")).toBe("25,00");
    expect(euroInputFromMinor("5")).toBe("0,05");
    expect(euroInputFromMinor(null)).toBe("");
  });
});

describe("settings to form and back (nothing is lost)", () => {
  it("keeps all four stored rules and produces exactly the payload the server schema accepts", () => {
    const form = formFromSettings({
      fourEyes: false,
      receiptRequiredAboveMinor: "4000",
      cashCountConfirmAboveMinor: null,
      receiptReminderDays: 14,
    });
    expect(form).toMatchObject({ fourEyes: false, receiptEnabled: true, receiptEuro: "40,00", cashCountEnabled: false, reminderDays: "14" });
    const payload = toPayload(form);
    expect(payload).toEqual({ fourEyes: false, receiptRequiredAboveEuro: "40,00", cashCountConfirmAboveEuro: null, receiptReminderDays: 14 });
    expect(financeControlsSchema.parse(payload)).toEqual({
      fourEyes: false,
      receiptRequiredAboveMinor: "4000",
      cashCountConfirmAboveMinor: null,
      receiptReminderDays: 14,
    });
  });

  it("sends null for a switched-off amount and keeps a sensible value in the field", () => {
    const form = formFromSettings({ fourEyes: true, receiptRequiredAboveMinor: null, cashCountConfirmAboveMinor: null, receiptReminderDays: 7 });
    expect(form.receiptEuro).toBe("25,00");
    expect(toPayload(form)).toMatchObject({ receiptRequiredAboveEuro: null, cashCountConfirmAboveEuro: null });
  });
});

describe("validateControls", () => {
  it("accepts the recommended values", () => {
    expect(validateControls(saved)).toEqual({});
  });

  it("explains a wrong amount only while its switch is on", () => {
    expect(validateControls({ ...saved, receiptEuro: "1.000,00" }).receiptEuro).toContain("zum Beispiel 25");
    expect(validateControls({ ...saved, receiptEnabled: false, receiptEuro: "" })).toEqual({});
    expect(validateControls({ ...saved, cashCountEuro: "" }).cashCountEuro).toBeTruthy();
  });

  it("limits the reminder to 1 to 90 days", () => {
    expect(validateControls({ ...saved, reminderDays: "0" }).reminderDays).toBeTruthy();
    expect(validateControls({ ...saved, reminderDays: "91" }).reminderDays).toBeTruthy();
    expect(validateControls({ ...saved, reminderDays: "" }).reminderDays).toBeTruthy();
    expect(validateControls({ ...saved, reminderDays: "90" })).toEqual({});
  });
});

describe("sameControls and matchesRecommended", () => {
  it("ignores how an amount is written", () => {
    expect(sameControls(saved, { ...saved, receiptEuro: "25" })).toBe(true);
    expect(sameControls(saved, { ...saved, receiptEuro: "25,01" })).toBe(false);
  });

  it("ignores the amount of a switched-off rule", () => {
    expect(sameControls({ ...saved, receiptEnabled: false, receiptEuro: "10" }, { ...saved, receiptEnabled: false, receiptEuro: "99" })).toBe(true);
  });

  it("knows when the values are the recommended ones", () => {
    expect(matchesRecommended(saved)).toBe(true);
    expect(matchesRecommended({ ...saved, fourEyes: false })).toBe(false);
  });
});

describe("examples", () => {
  it("says a receipt is needed OVER the amount, not from it", () => {
    expect(receiptExample(BigInt(2500))).toBe(
      `Beispiel: Bei 25,00${nbsp}€ braucht eine Ausgabe von 25,01${nbsp}€ einen Beleg. Eine Ausgabe von genau 25,00${nbsp}€ braucht keinen.`,
    );
    expect(receiptExample(BigInt(0))).toContain("jede Ausgabe");
  });

  it("covers the difference rule for the cash count", () => {
    expect(cashCountExample(BigInt(5000))).toContain("mehr als 50,00");
    expect(cashCountExample(BigInt(5000))).toContain("Fehlbetrag");
  });

  it("uses singular and plural for days", () => {
    expect(reminderExample(1)).toContain("einen Tag");
    expect(reminderExample(1)).toContain("seit 1 Tag“");
    expect(reminderExample(7)).toContain("7 Tage");
    expect(reminderExample(7)).toContain("seit 7 Tagen“");
  });
});

describe("describeValues", () => {
  it("shows each rule as a short value", () => {
    expect(describeValues(saved)).toEqual({
      receipt: `über 25,00${nbsp}€`,
      reminder: "Nach 7 Tagen",
      cashCount: `Ab mehr als 50,00${nbsp}€`,
      fourEyes: "Ja",
    });
  });

  it("says so when rules are off or strict", () => {
    const off = describeValues({ ...saved, receiptEnabled: false, cashCountEnabled: false, fourEyes: false, reminderDays: "1" });
    expect(off).toEqual({ receipt: "Kein Beleg nötig", reminder: "Nach 1 Tag", cashCount: "Nie nötig", fourEyes: "Nein" });
    expect(describeValues({ ...saved, receiptEuro: "0" }).receipt).toBe("jede Ausgabe");
  });

  it("does not invent a value for an unreadable amount or day count", () => {
    const broken = describeValues({ ...saved, receiptEuro: "abc", cashCountEuro: "", reminderDays: "" });
    expect(broken.receipt).toBe("Kein Beleg nötig");
    expect(broken.cashCount).toBe("Nie nötig");
    expect(broken.reminder).toBe("–");
  });

  it("gives the recommended values for the marker", () => {
    expect(recommendedValues()).toEqual(describeValues(RECOMMENDED_CONTROLS));
  });
});

describe("describeChanges", () => {
  it("reports nothing when nothing changed", () => {
    expect(describeChanges(saved, { ...saved, receiptEuro: "25" })).toEqual([]);
  });

  it("warns when the second person rule is switched off", () => {
    const [change] = describeChanges(saved, { ...saved, fourEyes: false });
    expect(change).toMatchObject({ key: "fourEyes", loosens: true });
    expect(change.consequence).toBeTruthy();
  });

  it("treats a higher receipt amount and switching it off as weaker, a lower amount as stricter", () => {
    expect(describeChanges(saved, { ...saved, receiptEuro: "100" })[0]).toMatchObject({ key: "receipt", loosens: true });
    expect(describeChanges(saved, { ...saved, receiptEnabled: false })[0]).toMatchObject({ key: "receipt", loosens: true });
    const stricter = describeChanges(saved, { ...saved, receiptEuro: "10" })[0];
    expect(stricter).toMatchObject({ key: "receipt", loosens: false });
    expect(stricter.consequence).toContain("Beleg fehlt");
  });

  it("says that an amount change also applies to bookings that already exist", () => {
    expect(describeChanges(saved, { ...saved, receiptEuro: "100" })[0].consequence).toContain("schon gebucht");
  });

  it("handles the cash count and the reminder", () => {
    expect(describeChanges(saved, { ...saved, cashCountEnabled: false })[0]).toMatchObject({ key: "cashCount", loosens: true });
    expect(describeChanges(saved, { ...saved, cashCountEuro: "20" })[0]).toMatchObject({ key: "cashCount", loosens: false });
    expect(describeChanges(saved, { ...saved, reminderDays: "1" })[0]).toMatchObject({ key: "reminder", loosens: false });
  });

  it("lists every change in a fixed order", () => {
    const keys = describeChanges(saved, { fourEyes: false, receiptEnabled: false, receiptEuro: "25,00", cashCountEnabled: false, cashCountEuro: "50,00", reminderDays: "3" }).map((change) => change.key);
    expect(keys).toEqual(["fourEyes", "receipt", "cashCount", "reminder"]);
  });

  it("keeps every change to one short sentence for the save bar", () => {
    const loosened = describeChanges(saved, { ...saved, fourEyes: false })[0];
    expect(changeSentence(loosened)).toBe(`${loosened.text} ${loosened.consequence}`);
    const stricter = describeChanges(saved, { ...saved, reminderDays: "3" })[0];
    expect(changeSentence(stricter)).toBe(stricter.text);
    for (const change of describeChanges(saved, { fourEyes: false, receiptEnabled: false, receiptEuro: "25,00", cashCountEnabled: false, cashCountEuro: "50,00", reminderDays: "3" })) {
      expect(change.text.length).toBeLessThan(90);
      expect((change.consequence ?? "").length).toBeLessThan(90);
    }
  });
});
