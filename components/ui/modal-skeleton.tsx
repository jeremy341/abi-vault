export function ModalSkeleton() {
  return (
    <div className="ui-form ui-modal-skeleton" aria-busy="true" aria-label="Dialoginhalt wird geladen">
      <span className="ui-skeleton" aria-hidden="true" data-modal-skeleton="field" />
      <span className="ui-skeleton" aria-hidden="true" data-modal-skeleton="field" />
      <span className="ui-skeleton" aria-hidden="true" data-modal-skeleton="multiline" />
    </div>
  );
}
