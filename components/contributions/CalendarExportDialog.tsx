"use client";

import { CalendarPlus } from "lucide-react";
import { useState } from "react";
import { Alert, Button, List, ModalBody, ModalCancel, ModalFooter, ModalHeader, Row } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { buildIcs, downloadCalendar, type CalendarEvent } from "@/features/contributions/ics";
import { formatGermanDate } from "@/lib/ui/calendar";

/**
 * Shows which dates go into the calendar file before it is created. Nothing is connected or
 * synced: the person gets a file and decides in their own calendar app what to do with it.
 */
export function CalendarExportDialog({ title, description, events, fileName, calendarName, onClose }: {
  title: string;
  description: string;
  events: ReadonlyArray<CalendarEvent>;
  fileName: string;
  calendarName: string;
  onClose: () => void;
}) {
  const [done, setDone] = useState(false);
  const alarm = events.find((event) => event.alarmDaysBefore !== undefined)?.alarmDaysBefore;

  function load() {
    downloadCalendar(fileName, buildIcs({ calendarName, events, now: new Date() }));
    setDone(true);
  }

  return (
    <Dialog label={title} onClose={onClose}>
      <ModalHeader title={title} description={description} />
      <ModalBody className="ui-form">
        {events.length ? (
          <List className="calendar-export-list">
            {events.map((event) => (
              <Row key={event.uid} title={event.summary} subtitle={`Am ${formatGermanDate(event.date)}`} />
            ))}
          </List>
        ) : (
          <Alert tone="neutral">Es gibt gerade keinen Termin, der noch vor euch liegt. Darum gibt es auch nichts für den Kalender.</Alert>
        )}
        <p className="ui-muted">
          Du bekommst eine Datei. Öffne sie, dann fragt dein Kalender, ob er die Termine übernehmen soll.
          {alarm ? ` Zu jedem Termin gehört eine Erinnerung ${alarm} ${alarm === 1 ? "Tag" : "Tage"} vorher; nicht jeder Kalender übernimmt sie.` : ""}
          {" "}Die Datei zeigt den Stand von heute. Ändert sich etwas, lade sie neu.
        </p>
        {done ? <Alert tone="success">Die Datei ist geladen. Öffne sie, damit dein Kalender die Termine übernimmt.</Alert> : null}
      </ModalBody>
      <ModalFooter>
        <ModalCancel>Schließen</ModalCancel>
        <Button variant="primary" onClick={load} disabled={!events.length}><CalendarPlus aria-hidden="true" /> Kalenderdatei laden</Button>
      </ModalFooter>
    </Dialog>
  );
}
