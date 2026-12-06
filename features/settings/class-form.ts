/* The class details on the Einstellungen page. */

export type ClassForm = {
  school: string;
  graduationYear: string;
};

/** What a class sees before anything is stored. The fields stay empty, so a save never stores an invented school or year. */
export const EMPTY_CLASS_FORM: ClassForm = {
  school: "",
  graduationYear: "",
};

/** True when nothing differs from the stored values. Spaces around the text do not count as a change. */
export function sameClassForm(a: ClassForm, b: ClassForm) {
  return a.school.trim() === b.school.trim()
    && a.graduationYear.trim() === b.graduationYear.trim();
}

/** The existing class settings action requires these values on every write. */
export function notificationsForClassSave(stored: unknown) {
  const preferences = stored && typeof stored === "object"
    ? stored as Partial<Record<"receipts" | "payments" | "goals", unknown>>
    : {};
  return {
    receipts: typeof preferences.receipts === "boolean" ? preferences.receipts : true,
    payments: typeof preferences.payments === "boolean" ? preferences.payments : true,
    goals: typeof preferences.goals === "boolean" ? preferences.goals : false,
  };
}
