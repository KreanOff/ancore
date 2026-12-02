import { useCallback, useState } from 'react';
import type { FormDialogData } from '../forms/FormDialog';
import { Modal } from '../shared/Modal';
import { FilterForm } from './FilterForm';

export default function SettingsDialog({
  data,
  api,
  csrfToken,
  onClose,
  onSaved,
  hostId,
  returnFocus,
}: {
  data: FormDialogData;
  api: string;
  csrfToken: string;
  onClose: () => void;
  onSaved: (url: string) => void;
  hostId?: string;
  returnFocus?: HTMLElement | null;
}) {
  const [state, setState] = useState({ dirty: data.form.bound, pending: false });
  const report = useCallback((dirty: boolean, pending: boolean) => {
    setState({ dirty, pending });
  }, []);
  return (
    <Modal
      title={data.title}
      className="work-modal"
      size={data.form.compact ? 'compact' : 'panel'}
      hostId={hostId}
      returnFocus={returnFocus}
      dirty={state.dirty}
      pending={state.pending}
      onClose={onClose}
    >
      <FilterForm
        data={data}
        api={api}
        csrfToken={csrfToken}
        onStateChange={report}
        onSaved={onSaved}
      />
    </Modal>
  );
}
