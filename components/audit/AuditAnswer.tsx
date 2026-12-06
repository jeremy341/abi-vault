import { AlertTriangle, ArrowRight, CircleCheck, Eye } from "lucide-react";
import Link from "next/link";
import { Card, Hero } from "@/components/kit";
import { LEVEL_LABEL, type AuditAnswer as Answer, type PlainCheck, type PlainLevel } from "@/features/audit/plain";

const ICON: Record<PlainLevel, typeof CircleCheck> = { ok: CircleCheck, look: Eye, problem: AlertTriangle };

/** "Passt bei unserer Kasse alles?" and the one-line answer. */
export function AuditVerdict({ answer }: { answer: Answer }) {
  const facts = [
    { label: LEVEL_LABEL.problem, value: String(answer.counts.problem), tone: answer.counts.problem ? ("danger" as const) : undefined },
    { label: LEVEL_LABEL.look, value: String(answer.counts.look), tone: answer.counts.look ? ("warning" as const) : undefined },
    { label: LEVEL_LABEL.ok, value: String(answer.counts.ok) },
  ];
  return (
    <Hero label="Passt bei unserer Kasse alles?" value={answer.headline} facts={facts} data-level={answer.level}>
      <p className="audit-verdict-note">{answer.summary}</p>
    </Hero>
  );
}

/** The checklist: what is the case, why it matters, and where to see it. Problems come first. */
export function AuditChecks({ checks }: { checks: ReadonlyArray<PlainCheck> }) {
  return (
    <Card title="Das haben wir geprüft" description="Tippe auf eine Zeile, um die Liste dazu zu öffnen." flush clip>
      <ul className="audit-checks">
        {checks.map((check) => {
          const Icon = ICON[check.level];
          return (
            <li key={check.id}>
              <Link className="audit-check" href={check.href} data-level={check.level}>
                <span className="audit-check-icon" aria-hidden="true"><Icon size={20} /></span>
                <span className="audit-check-text">
                  <span className="audit-check-level">{LEVEL_LABEL[check.level]}</span>
                  <span className="audit-check-headline">{check.headline}</span>
                  <span className="audit-check-explain">{check.explain}</span>
                  <span className="audit-check-link">{check.linkLabel}<ArrowRight aria-hidden="true" size={14} /></span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
