/* The class details and notification choices of the Einstellungen page. Pure helpers, no React. */

export type NotificationChoices = { receipts: boolean; payments: boolean; goals: boolean };

export type ClassForm = {
  school: string;
  graduationYear: string;
  notifications: NotificationChoices;
};

/** What a class sees before anything is stored. The fields stay empty, so a save never stores an invented school or year. */
export const EMPTY_CLASS_FORM: ClassForm = {
  school: "",
  graduationYear: "",
  notifications: { receipts: true, payments: true, goals: false },
};

/** True when nothing differs from the stored values. Spaces around the text do not count as a change. */
export function sameClassForm(a: ClassForm, b: ClassForm) {
  return a.school.trim() === b.school.trim()
    && a.graduationYear.trim() === b.graduationYear.trim()
    && a.notifications.receipts === b.notifications.receipts
    && a.notifications.payments === b.notifications.payments
    && a.notifications.goals === b.notifications.goals;
}
