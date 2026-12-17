import type { FormEvent } from 'react';

// Only the toolbar's own search box submits the form. Filter popovers have separate inputs.
const timers = new WeakMap<HTMLFormElement, ReturnType<typeof setTimeout>>();

export function cancelSearch(form: HTMLFormElement) {
  clearTimeout(timers.get(form));
  timers.delete(form);
}

function schedule(event: FormEvent<HTMLFormElement>) {
  const input = event.target;
  const form = event.currentTarget;
  if (!(input instanceof HTMLInputElement) || input.name !== 'q') return;
  cancelSearch(form);
  if ((event.nativeEvent as InputEvent).isComposing) return;
  timers.set(
    form,
    setTimeout(() => {
      timers.delete(form);
      if (form.isConnected && input.form === form) form.requestSubmit();
    }, 300),
  );
}

export const liveSearch = {
  onInput: schedule,
  onCompositionEnd: schedule,
  onSubmitCapture: (event: FormEvent<HTMLFormElement>) => cancelSearch(event.currentTarget),
};
