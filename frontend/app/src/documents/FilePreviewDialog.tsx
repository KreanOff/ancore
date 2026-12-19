import { type ReactNode, useState } from 'react';
import { Icon } from '../shared/Icon';
import { t } from '../shared/i18n';
import { Modal } from '../shared/Modal';
import { FileIcon } from './Icons';
import { bytes, type FilePreview } from './types';

export function FilePreviewDialog({
  title,
  name = title,
  variant,
  preview,
  contentUrl,
  downloadUrl,
  pending = false,
  returnFocus,
  onClose,
  children,
  actions,
}: {
  title: string;
  name?: string;
  variant?: string;
  preview?: FilePreview;
  contentUrl?: string;
  downloadUrl?: string;
  pending?: boolean;
  returnFocus?: HTMLElement | null;
  onClose: () => void;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  const [imageState, setImageState] = useState('loading');
  return (
    <Modal
      title={title}
      className="documents-modal documents-preview-modal"
      returnFocus={returnFocus}
      pending={pending}
      onClose={onClose}
    >
      <div className="tasks-modal__form">
        <div
          className="tasks-modal__body documents-preview-body"
          tabIndex={0}
          aria-label={t('Zawartość pliku')}
        >
          {children}
          {preview ? (
            <>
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
                    src={contentUrl}
                    alt={name}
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
                  src={contentUrl}
                  title={t('Podgląd PDF: {title}', { title: name })}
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
                    <section
                      key={index}
                      className="documents-preview-sheet"
                      aria-label={sheet.name}
                    >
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
                  <FileIcon variant={variant} />
                  <p>{preview.message}</p>
                </div>
              )}
            </>
          ) : null}
        </div>
        <footer className="tasks-modal__footer">
          {actions}
          {downloadUrl && preview?.kind !== 'unavailable' ? (
            <a href={downloadUrl} className="btn btn-primary" download>
              <Icon name="download" />
              {t('Pobierz')}
            </a>
          ) : null}
          <button type="button" className="btn btn-secondary" disabled={pending} data-close-modal>
            {t('Zamknij')}
          </button>
        </footer>
      </div>
    </Modal>
  );
}
