export function ModalSkeleton() {
  return (
    <div className="ui-form" aria-busy="true" aria-label="Dialoginhalt wird geladen">
      <span className="ui-skeleton" aria-hidden="true" style={{ height: "2.75rem" }} />
      <span className="ui-skeleton" aria-hidden="true" style={{ height: "2.75rem" }} />
      <span className="ui-skeleton" aria-hidden="true" style={{ height: "6rem" }} />
    </div>
  );
}
