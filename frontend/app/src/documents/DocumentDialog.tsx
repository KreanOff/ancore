import { t } from '../shared/i18n';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { FieldControl, focusFormError, type FormSchema } from '../forms/FormDialog';
import { Modal } from '../shared/Modal';
import { Icon } from '../shared/Icon';
import { FileName } from '../shared/FileName';
import { errorMessage } from '../shared/api';
import { type Page, PageError, pageRequest } from '../shared/page';
import { FileIcon } from './Icons';
import { IconColorField } from './IconColorField';
import { bytes, type DocumentModal } from './types';

const uploadTimeoutMs = 5 * 60_000;

function showDriveSharing(schema: FormSchema | null) {
  const field = schema?.fields.find((field) => field.name === 'visibility');
  const value = Array.isArray(field?.value) ? field.value[0] : field?.value;
  return !!field && value !== 'workspace';
}

export default function DocumentDialog({
  data,
  api,
  token,
  files = [],
  onClose,
  onOpen,
  onSaved,
  returnFocus,
}: {
  data: DocumentModal;
  api: string;
  token: string;
  files?: File[];
  onClose: () => void;
  onOpen: (url: string) => void;
  onSaved: (url: string) => unknown;
  returnFocus?: HTMLElement | null;
}) {
  const [schema, setSchema] = useState(data.form),
    [pending, setPending] = useState(false),
    [dirty, setDirty] = useState(false),
    [showSharing, setShowSharing] = useState(() => showDriveSharing(data.form)),
    [error, setError] = useState(''),
    [selected, setSelected] = useState<File[]>([]),
    [created, setCreated] = useState<{ editor_url: string; redirect: string } | null>(null),
    [imageState, setImageState] = useState('loading');
  const form = useRef<HTMLFormElement>(null),
    sharing = useRef<HTMLDivElement>(null),
    input = useRef<HTMLInputElement>(null),
    errorTarget = useRef<HTMLDivElement>(null),
    life = useRef(new AbortController()),
    sending = useRef(false);
  const item = data.document,
    preview = data.preview;
  useEffect(() => {
    const element = form.current;
    const change = (event: Event) => {
      setDirty(true);
      if (event.target instanceof HTMLSelectElement && event.target.name === 'visibility')
        setShowSharing(event.target.value === 'private');
    };
    element?.addEventListener('input', change);
    element?.addEventListener('change', change);
    return () => {
      life.current.abort();
      element?.removeEventListener('input', change);
      element?.removeEventListener('change', change);
    };
  }, []);
  useEffect(() => {
    if (showSharing && sharing.current) window.AncoreCustomSelect?.refresh(sharing.current);
  }, [showSharing]);
  useEffect(() => {
    // Dropping files onto the directory starts the upload immediately.
    if (files.length && updateUpload(files)) form.current?.requestSubmit();
  }, []);
  useEffect(() => {
    if (error && !pending) focusFormError(form.current, errorTarget.current);
  }, [error, pending]);
  function close() {
    const element =
      form.current?.closest<HTMLElement>('.tasks-modal') ||
      document.querySelector<HTMLElement>('.documents-preview-modal');
    if (element) window.AncoreTaskModals?.close(element);
  }
  function switchModal(url: string) {
    if (!dirty) {
      onOpen(url);
      return;
    }
    window.showConfirmModal({
      title: t('Niezapisane zmiany'),
      message: t('Otworzyć inny widok bez zapisania zmian?'),
      confirmText: t('Otwórz bez zapisu'),
      cancelText: t('Wróć do edycji'),
      onConfirm: () => {
        setDirty(false);
        onOpen(url);
      },
    });
  }
  function updateUpload(next: File[]) {
    if (!input.current || sending.current) return false;
    const overLimit = next.length > data.max_files;
    // The native picker replaces its FileList. Keep it in sync with the list
    // shown in the dialog, including when a new batch is rejected.
    const accepted = overLimit ? selected : next;
    const transfer = new DataTransfer();
    accepted.forEach((file) => transfer.items.add(file));
    input.current.files = transfer.files;
    setSelected(accepted);
    setDirty(accepted.length > 0);
    setSchema(data.form);
    setError(
      overLimit
        ? t('Prześlij jednocześnie maksymalnie {count} plików.', { count: data.max_files })
        : '',
    );
    return !overLimit;
  }
  async function save(event?: FormEvent) {
    event?.preventDefault();
    if (sending.current || created || !form.current) return;
    const body = new FormData(form.current);
    sending.current = true;
    setPending(true);
    setError('');
    let tab: Window | null = null;
    if (data.create_editor) {
      tab = window.open('about:blank', '_blank');
      if (tab) {
        tab.opener = null;
        tab.document.title = t('Otwieranie dokumentu | Ancore');
        tab.document.body.textContent = t('Tworzenie dokumentu…');
      }
    }
    try {
      const result = await pageRequest<{ redirect: string; editor_url?: string }>(
        api,
        data.action,
        token,
        life.current.signal,
        body,
        data.upload ? uploadTimeoutMs : undefined,
      );
      if (life.current.signal.aborted) return;
      if (result.editor_url) {
        if (tab && !tab.closed) {
          tab.location.replace(result.editor_url);
          tab = null;
        } else {
          setCreated({ editor_url: result.editor_url, redirect: result.redirect });
          setDirty(false);
          return;
        }
      }
      flushSync(() => {
        setDirty(false);
        setPending(false);
      });
      await onSaved(result.redirect);
    } catch (e) {
      if (life.current.signal.aborted) return;
      if (e instanceof PageError) {
        const corrected = (e.data as unknown as Page).data as DocumentModal | undefined;
        if (corrected?.form) {
          setSchema(corrected.form);
          setShowSharing(showDriveSharing(corrected.form));
          if (corrected.form.fields.some((field) => field.errors.length)) {
            setError(t('Popraw zaznaczone pola.'));
            return;
          }
        }
      }
      setError(errorMessage(e));
    } finally {
      if (tab && !tab.closed) tab.close();
      sending.current = false;
      setPending(false);
    }
  }
  async function operation(url: string, newTab = false) {
    if (sending.current) return;
    sending.current = true;
    setPending(true);
    setError('');
    let tab: Window | null = newTab ? window.open('about:blank', '_blank') : null;
    if (tab) tab.opener = null;
    try {
      const result = await pageRequest<{ redirect: string }>(
        api,
        url,
        token,
        life.current.signal,
        new FormData(),
      );
      if (newTab && result.redirect.endsWith('/editor/')) {
        if (tab && !tab.closed) {
          tab.location.replace(result.redirect);
          tab = null;
          flushSync(() => setPending(false));
          close();
        } else setCreated({ editor_url: result.redirect, redirect: data.return_url });
      } else {
        tab?.close();
        tab = null;
        flushSync(() => setPending(false));
        await onSaved(result.redirect);
      }
    } catch (e) {
      if (!life.current.signal.aborted) setError(errorMessage(e));
    } finally {
      tab?.close();
      sending.current = false;
      setPending(false);
    }
  }
  const errors = (schema: FormSchema | null) => (
    <>
      {error ? (
        <div
          className="tasks-modal__errors app-form-wide"
          role="alert"
          tabIndex={-1}
          ref={errorTarget}
        >
          {error}
        </div>
      ) : null}
      {schema?.errors.length ? (
        <div className="tasks-modal__errors app-form-wide" role="alert">
          {schema.errors.map((message, index) => (
            <p key={index}>{message}</p>
          ))}
        </div>
      ) : null}
    </>
  );
  if (preview)
    return (
      <Modal
        title={data.title}
        className="documents-modal documents-preview-modal"
        returnFocus={returnFocus}
        pending={pending}
        onClose={() => {
          if (created) void onSaved(created.redirect);
          else onClose();
        }}
      >
        <div className="tasks-modal__form">
          <div
            className="tasks-modal__body documents-preview-body"
            tabIndex={0}
            aria-label={t('Zawartość pliku')}
          >
            {errors(null)}
            {data.convert_url ? (
              <div className="office-import-form">
                <p className="documents-preview-notice">
                  {t(
                    'Utwórz kopię w nowym formacie do edycji. Oryginalny plik zostanie zachowany.',
                  )}
                </p>
                <button
                  type="button"
                  className="btn btn-primary app-action-pill"
                  disabled={pending}
                  onClick={() => void operation(data.convert_url, true)}
                >
                  {t('Otwórz kopię w pełnym edytorze')}
                </button>
              </div>
            ) : null}
            {data.import_url ? (
              <div className="office-import-form">
                <p className="documents-preview-notice">
                  {t(
                    'Możesz redagować kopię samego tekstu, bez obrazów i układu oryginału. Oryginalny plik zostanie zachowany.',
                  )}
                </p>
                <button
                  type="button"
                  className="btn btn-secondary app-action-pill app-action-primary"
                  disabled={pending}
                  onClick={() => void operation(data.import_url)}
                >
                  {t('Utwórz edytowalną kopię')}
                </button>
              </div>
            ) : null}
            {created ? (
              <p className="documents-preview-notice">
                <a href={created.editor_url} target="_blank" rel="noopener">
                  {t('Otwórz edytor w nowej karcie')}
                </a>
              </p>
            ) : null}
            {preview.note ? <p className="documents-preview-notice">{preview.note}</p> : null}
            {preview.truncated ? (
              <p className="documents-preview-notice" role="status">
                {t(
                  'Wyświetlono część zawartości ze względu na rozmiar pliku. Pobierz plik, aby zobaczyć całość.',
                )}
              </p>
            ) : null}
            {preview.kind === 'image' ? (
              <>
                {imageState === 'loading' ? (
                  <p className="documents-preview-notice" role="status">
                    {t('Ładowanie podglądu…')}
                  </p>
                ) : null}
                <img
                  className="documents-preview-image"
                  src={data.content_url}
                  alt={item?.name || data.title}
                  hidden={imageState === 'error'}
                  onLoad={() => setImageState('loaded')}
                  onError={() => setImageState('error')}
                />
                {imageState === 'error' ? (
                  <p className="documents-preview-notice" role="alert">
                    {t('Nie udało się wyświetlić obrazu. Spróbuj ponownie lub pobierz plik.')}
                  </p>
                ) : null}
              </>
            ) : preview.kind === 'pdf' ? (
              <iframe
                className="documents-preview-pdf"
                src={data.content_url}
                title={t('Podgląd PDF: {title}', { title: data.title })}
              />
            ) : preview.kind === 'text' ? (
              preview.text ? (
                <pre className="documents-preview-text">{preview.text}</pre>
              ) : (
                <p className="documents-preview-notice">{t('Brak tekstu do wyświetlenia.')}</p>
              )
            ) : preview.kind === 'sheets' ? (
              preview.sheets?.length ? (
                preview.sheets.map((sheet, index) => (
                  <section key={index} className="documents-preview-sheet" aria-label={sheet.name}>
                    <h3>{sheet.name}</h3>
                    {sheet.rows.length ? (
                      <div
                        className="documents-preview-table-scroll"
                        tabIndex={0}
                        role="region"
                        aria-label={t('Dane: {name}', { name: sheet.name })}
                      >
                        <table className="documents-preview-table">
                          <tbody>
                            {sheet.rows.map((row, index) => (
                              <tr key={index}>
                                <th scope="row">{row.number}</th>
                                {row.cells.map((cell, index) => (
                                  <td key={index}>{cell}</td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="documents-preview-notice">{t('Arkusz jest pusty.')}</p>
                    )}
                  </section>
                ))
              ) : (
                <p className="documents-preview-notice">{t('Brak danych do wyświetlenia.')}</p>
              )
            ) : preview.kind === 'archive' || preview.kind === 'hard-drive' ? (
              preview.entries?.length ? (
                <div
                  className="documents-preview-table-scroll"
                  tabIndex={0}
                  role="region"
                  aria-label={t('Zawartość archiwum')}
                >
                  <table className="documents-preview-table app-data-table app-data-table--native">
                    <thead>
                      <tr>
                        <th scope="col">
                          <span className="app-table-heading">
                            <Icon name="file-text" />
                            {t('Nazwa')}
                          </span>
                        </th>
                        <th scope="col">
                          <span className="app-table-heading">
                            <Icon name="hard-drive" />
                            {t('Rozmiar')}
                          </span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.entries.map((entry, index) => (
                        <tr key={index}>
                          <td>
                            {entry.name}
                            {entry.folder ? ' (folder)' : ''}
                          </td>
                          <td>{bytes(entry.size)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="documents-preview-notice">{t('Archiwum jest puste.')}</p>
              )
            ) : (
              <div className="documents-preview-fallback" role="status">
                <FileIcon variant={item?.variant} />
                <p>{preview.message}</p>
              </div>
            )}
          </div>
          <footer className="tasks-modal__footer">
            {item?.edit_url ? (
              <button
                type="button"
                className="btn btn-secondary"
                disabled={pending}
                onClick={() => onOpen(item.edit_url)}
              >
                {t('Edytuj dane')}
              </button>
            ) : null}
            {preview.kind !== 'unavailable' ? (
              <a href={item?.download_url} className="btn btn-primary" download>
                <Icon name="download" />
                {t('Pobierz')}
              </a>
            ) : null}
            <button type="button" className="btn btn-secondary" disabled={pending} onClick={close}>
              {t('Zamknij')}
            </button>
          </footer>
        </div>
      </Modal>
    );
  return (
    <Modal
      title={created ? t('Dokument utworzony') : data.title}
      size={schema?.compact ? 'compact' : 'panel'}
      className="documents-modal"
      returnFocus={returnFocus}
      dirty={dirty}
      pending={pending}
      onClose={() => {
        if (created) void onSaved(created.redirect);
        else onClose();
      }}
    >
      <form
        ref={form}
        className="tasks-modal__form"
        tabIndex={data.upload ? -1 : undefined}
        onSubmit={save}
        aria-busy={pending}
        encType="multipart/form-data"
        onPaste={(e) => {
          if (!data.upload || !e.clipboardData.files.length) return;
          e.preventDefault();
          updateUpload([...selected, ...e.clipboardData.files]);
        }}
        onDragOver={(e) => {
          if (data.upload && e.dataTransfer.types.includes('Files')) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        onDrop={(e) => {
          if (!data.upload || !e.dataTransfer.types.includes('Files')) return;
          e.preventDefault();
          e.stopPropagation();
          if (sending.current) return;
          const directories = Array.from(e.dataTransfer.items).some(
            (item) => item.webkitGetAsEntry?.()?.isDirectory,
          );
          if (directories) {
            setError(
              t(
                'Przeciągnij pojedyncze pliki. Przesyłanie folderów z komputera nie jest obsługiwane.',
              ),
            );
            return;
          }
          updateUpload([...selected, ...e.dataTransfer.files]);
        }}
      >
        <div className="tasks-modal__body documents-form app-form-layout">
          {errors(schema)}
          {created ? (
            <p className="documents-muted app-form-wide" role="status">
              {t('Dokument został zapisany. Otwórz edytor w nowej karcie.')}
            </p>
          ) : (
            <>
              {data.template_create ? (
                <p className="documents-muted app-form-wide">
                  {data.has_templates
                    ? t(
                        'Powstanie niezależna kopia ostatnio zapisanej treści szablonu. Najpierw zapisz zmiany w jego edytorze.',
                      )
                    : t('Nie masz jeszcze szablonów dokumentów.')}
                </p>
              ) : null}
              {data.location ? (
                <p className="documents-muted documents-modal-location app-form-wide">
                  {data.location}
                </p>
              ) : null}
              {item ? (
                <div className="documents-file-summary app-form-wide">
                  <span className="documents-file-icon">
                    <FileIcon variant={item.variant} />
                  </span>
                  <div>
                    {item.filename}
                    <small>
                      {item.extension} · {item.size} {t('· Dodano')} {item.created}
                    </small>
                  </div>
                  <a
                    className="tasks-icon-button documents-icon-button"
                    href={item.download_url}
                    download
                    aria-label={t('Pobierz plik')}
                  >
                    <Icon name="download" />
                  </a>
                </div>
              ) : null}
              <fieldset className="resources-react-fieldset" disabled={pending}>
                {schema?.fields.some((field) => ['name', 'title'].includes(field.name)) ? (
                  <div className="app-form-heading">
                    {schema.fields
                      .filter((field) => ['name', 'title', 'visibility'].includes(field.name))
                      .map((field) => (
                        <FieldControl key={field.name} field={field} />
                      ))}
                  </div>
                ) : null}
                {schema?.fields
                  .filter((field) => field.name === 'description')
                  .map((field) => (
                    <div key={field.name} className="app-form-description" hidden={field.hidden}>
                      <FieldControl field={field} />
                    </div>
                  ))}
                {schema?.fields
                  .filter(
                    (field) => !['name', 'title', 'visibility', 'description'].includes(field.name),
                  )
                  .map((field) =>
                    field.name === 'color' ? (
                      <IconColorField
                        key={field.name}
                        field={field}
                        initialColor={data.preview_color}
                        defaultColor={data.default_color}
                        kind={data.color_kind === 'library' ? 'library' : 'folder'}
                        onChange={() => setDirty(true)}
                      />
                    ) : field.name === 'shared_with' ? (
                      <div
                        key={field.name}
                        className="app-form-wide"
                        ref={sharing}
                        hidden={!showSharing}
                      >
                        <FieldControl field={field} />
                      </div>
                    ) : field.type === 'file' ? (
                      <div
                        key={field.name}
                        className="documents-field tasks-form-field app-form-field app-form-wide"
                      >
                        <label htmlFor={field.id}>
                          {field.label}
                          {field.label_required ? ' *' : ''}
                        </label>
                        <div className={data.upload ? 'documents-upload-control' : undefined}>
                          {data.upload ? (
                            <p className="documents-upload-hint" id={`${field.id}_help`}>
                              <Icon name="cloud-upload" />
                              <span>
                                {t(
                                  'Przeciągnij pliki tutaj, wklej je ze schowka lub wybierz z komputera.',
                                )}
                                <small>
                                  {data.office_upload
                                    ? t(
                                        'Dokumenty, arkusze i prezentacje: PDF, DOCX, XLSX, PPTX, DOC, XLS, PPT, CSV, RTF i TXT.',
                                      )
                                    : t('Dokumenty, arkusze, obrazy i archiwa.')}{' '}
                                  {t('Maks.')} {data.max_size}{' '}
                                  {t('na plik, do {count} plików jednocześnie.', {
                                    count: data.max_files,
                                  })}
                                </small>
                              </span>
                            </p>
                          ) : null}
                          <input
                            ref={input}
                            id={field.id}
                            name={field.name}
                            type="file"
                            className="form-input"
                            multiple={field.multiple}
                            accept={field.attrs.accept}
                            required={field.required}
                            aria-invalid={!!field.errors.length}
                            aria-describedby={
                              [
                                data.upload && `${field.id}_help`,
                                field.errors.length && `${field.id}_error`,
                              ]
                                .filter(Boolean)
                                .join(' ') || undefined
                            }
                            onChange={(e) => {
                              const chosen = Array.from(e.currentTarget.files || []);
                              if (data.upload) updateUpload([...selected, ...chosen]);
                              else setSelected(chosen);
                            }}
                          />
                        </div>
                        {field.errors.length ? (
                          <div
                            className="tasks-modal__errors"
                            role="alert"
                            id={`${field.id}_error`}
                          >
                            {field.errors.map((message, index) => (
                              <p key={index}>{message}</p>
                            ))}
                          </div>
                        ) : null}
                        {selected.length ? (
                          <ul
                            className="file-list documents-upload-files"
                            aria-label={t('Wybrane pliki')}
                            aria-live="polite"
                            aria-atomic="true"
                          >
                            {selected.map((file, index) => (
                              <li key={index} className="file-item">
                                <div className="file-details">
                                  <div className="file-name">
                                    <FileName name={file.name} />
                                  </div>
                                  <div className="file-size">{bytes(file.size)}</div>
                                </div>
                                {data.upload ? (
                                  <button
                                    type="button"
                                    className="tasks-icon-button documents-icon-button"
                                    aria-label={t('Usuń oczekujący plik {name}', {
                                      name: file.name,
                                    })}
                                    onClick={() => {
                                      updateUpload(selected.filter((_, i) => i !== index));
                                      if (index === selected.length - 1) input.current?.focus();
                                    }}
                                  >
                                    <Icon name="x" />
                                  </button>
                                ) : null}
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    ) : (
                      <FieldControl key={field.name} field={field} />
                    ),
                  )}
              </fieldset>
            </>
          )}
        </div>
        <footer className="tasks-modal__footer">
          {item && !created ? (
            <button
              type="button"
              className="btn btn-secondary"
              disabled={pending}
              onClick={() => {
                if (item.full_editor) window.open(item.editor_url, '_blank', 'noopener');
                else switchModal(item.preview_url!);
              }}
            >
              {item.full_editor ? t('Otwórz edytor') : t('Podgląd pliku')}
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn-secondary app-action-pill"
            disabled={pending}
            onClick={() => {
              if (created) {
                void onSaved(created.redirect);
              } else close();
            }}
          >
            {created ? t('Wróć do dokumentów') : t('Anuluj')}
          </button>
          {created ? (
            <a href={created.editor_url} className="btn btn-primary" target="_blank" rel="noopener">
              {t('Otwórz edytor')}
            </a>
          ) : (
            <button
              type="submit"
              className="tasks-modal__submit"
              disabled={pending || (data.template_create && !data.has_templates)}
            >
              {pending ? t('Zapisywanie…') : schema?.submit_label}
            </button>
          )}
        </footer>
      </form>
    </Modal>
  );
}
