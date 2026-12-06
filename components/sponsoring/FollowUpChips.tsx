"use client";

import { Button } from "@/components/kit";
import { berlinDay } from "@/features/sponsoring/berlin";
import { FOLLOW_UPS, followUpDay } from "./follow-up";

/* Sits beside a date field, never inside its Field: a label around buttons presses the first one. */
export function FollowUpChips({ value, onChange }: { value: string; onChange: (day: string) => void }) {
  const today = berlinDay();
  return (
    <div className="sponsor-follow-ups" role="group" aria-label="Termin schnell wählen">
      {FOLLOW_UPS.map((option) => {
        const day = followUpDay(today, option.days);
        return (
          <Button key={option.days} type="button" size="sm" variant={value === day ? "primary" : "secondary"} aria-pressed={value === day} onClick={() => onChange(day)}>
            {option.label}
          </Button>
        );
      })}
      {value ? <Button type="button" size="sm" variant="ghost" onClick={() => onChange("")}>Ohne Termin</Button> : null}
    </div>
  );
}
