import { type ReactNode, useEffect, useRef } from 'react';
import { locale, t } from '../shared/i18n';
import { FileIcon } from '../documents/Icons';
import { Avatar } from '../shared/Avatar';
import { FileName } from '../shared/FileName';
import { Icon } from '../shared/Icon';
import type { PreviewTarget } from './AttachmentPreview';
import type { Activity, FileData, TaskData } from './types';

function AttachmentDetails({
  name,
  variant,
  type_class = '',
  size,
}: {
  name: string;
  variant: string;
  type_class?: string;
  size: string;
}) {
  return (
    <>
      <span className={`attachment-icon attachment-icon--lg ${type_class}`}>
        <FileIcon variant={variant} />
      </span>
      <span className="tasks-attachment-details">
        <span className="tasks-attachment-name">
          <FileName name={name} />
        </span>
        <span className="tasks-attachment-size">{size}</span>
      </span>
    </>
  );
}

// Match AttachmentPresentation.get_formatted_size before Django saves the file.
function attachmentSize(bytes: number) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let unit = 0;
  while (bytes >= 1024 && unit < units.length - 1) {
    bytes /= 1024;
    unit++;
  }
  return `${bytes.toFixed(1)} ${units[unit]}`;
}

function PendingImage({ file }: { file: File }) {
  const thumbnail = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const image = thumbnail.current;
    if (!image) return;
    const url = URL.createObjectURL(file);
    image.hidden = false;
    image.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <img
      ref={thumbnail}
      alt=""
      decoding="async"
      onError={(event) => (event.currentTarget.hidden = true)}
    />
  );
}

export function PendingAttachment({
  file,
  variants,
  disabled,
  removeLabel,
  onRemove,
}: {
  file: File;
  variants: TaskData['attachment_variants'];
  disabled: boolean;
  removeLabel: string;
  onRemove: () => void;
}) {
  const { name } = file;
  const dot = name.lastIndexOf('.');
  const variant = dot > 0 ? variants[name.slice(dot).toLowerCase()] : undefined;
  return (
    <div className="tasks-attachment-card tasks-attachment-card--pending">
      <span className="tasks-attachment-info">
        {variant === 'image' && <PendingImage file={file} />}
        <AttachmentDetails
          name={name}
          variant={variant ?? 'generic'}
          size={attachmentSize(file.size)}
        />
      </span>
      <button
        type="button"
        className="tasks-delete-attach-btn"
        aria-label={removeLabel}
        disabled={disabled}
        onClick={onRemove}
      >
        <Icon name="x" />
      </button>
    </div>
  );
}

type OpenPreview = (target: PreviewTarget) => void;

function AttachmentCard({
  file,
  onPreview,
  children,
}: {
  file: FileData;
  onPreview: OpenPreview;
  children?: ReactNode;
}) {
  const label = t('Podgląd: {label}', { label: file.name });
  return (
    <div className="tasks-attachment-card">
      <a
        className="tasks-attachment-info"
        href={file.preview_url}
        aria-haspopup="dialog"
        aria-label={label}
        title={label}
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          onPreview({ file, trigger: event.currentTarget });
        }}
      >
        {file.image && (
          <img
            src={file.url}
            alt=""
            loading="lazy"
            decoding="async"
            onError={(event) => (event.currentTarget.hidden = true)}
          />
        )}
        <AttachmentDetails {...file} />
      </a>
      <a
        className="tasks-icon-button documents-icon-button"
        href={file.url}
        download={file.name}
        title={t('Pobierz plik')}
        aria-label={t('Pobierz plik „{name}”', { name: file.name })}
      >
        <Icon name="download" />
      </a>
      {children}
    </div>
  );
}

export function ActivityItem({ item, onPreview }: { item: Activity; onPreview: OpenPreview }) {
  const m = item.metadata;
  return (
    <article
      className={`tasks-issue-feed-item ${item.kind === 'comment' ? 'tasks-issue-feed-item--comment' : ''}`}
    >
      <Avatar data={item.avatar} className="tasks-issue-avatar" />
      <div className="tasks-issue-feed-body">
        <p>
          <strong>{item.actor}</strong>
          {item.kind !== 'comment' ? ' ' + item.message + ' ' : ' '}
          <time dateTime={item.created_at}>
            {new Date(item.created_at).toLocaleString(locale, {
              timeZone: 'Europe/Warsaw',
              day: '2-digit',
              month: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </time>
        </p>
        {item.kind === 'comment' ? (
          <>
            <div className="tasks-issue-chat-message">
              {item.comment_parts?.map((part, index) =>
                part.mention ? <mark key={index}>{part.text}</mark> : part.text,
              ) ?? item.message}
            </div>
            <Attachments
              files={item.files}
              label={t('Załączniki w wiadomości')}
              onPreview={onPreview}
            />
          </>
        ) : m.changes?.length ? (
          m.changes.map((change, index) => (
            <p className="tasks-issue-feed-note tasks-issue-change-line" key={index}>
              {change.field.charAt(0).toUpperCase() + change.field.slice(1)}:{' '}
              {change.from_label ? (
                <>
                  <strong>{change.from_label}</strong> →{' '}
                </>
              ) : null}
              <strong>{change.to_label}</strong>
            </p>
          ))
        ) : m.from_label || m.to_label ? (
          <p className="tasks-issue-feed-note tasks-issue-change-line">
            {m.from_label ? (
              <>
                <strong>{m.from_label}</strong> →{' '}
              </>
            ) : null}
            <strong>{m.to_label}</strong>
          </p>
        ) : m.old_status_label || m.new_status_label ? (
          <p className="tasks-issue-feed-note tasks-issue-change-line">
            <strong>{m.old_status_label}</strong> → <strong>{m.new_status_label}</strong>
          </p>
        ) : m.fields ? (
          <p className="tasks-issue-feed-note">
            {t('Zmienione pola:')} <strong>{m.fields.join(', ')}</strong>
          </p>
        ) : item.action === 'created' && m.title ? (
          <p className="tasks-issue-feed-note">
            {t('Tytuł:')} <strong>{m.title}</strong>
          </p>
        ) : m.count ? (
          <p className="tasks-issue-feed-note">
            {t('Liczba:')} <strong>{m.count}</strong>
          </p>
        ) : m.subtask_title ? (
          <p className="tasks-issue-feed-note">
            <strong>{m.subtask_title}</strong>
          </p>
        ) : null}
      </div>
    </article>
  );
}

export function Attachments({
  files,
  onPreview,
  label = t('Załączniki'),
  remove,
}: {
  files: FileData[];
  onPreview: OpenPreview;
  label?: string;
  remove?: (file: FileData) => void;
}) {
  return files.length ? (
    <section className="tasks-issue-attachments" aria-label={label}>
      <div className="tasks-attachments-grid">
        {files.map((file) => (
          <AttachmentCard key={file.id} file={file} onPreview={onPreview}>
            {remove ? (
              <button
                type="button"
                className="tasks-delete-attach-btn"
                aria-label={t('Usuń załącznik {name}', { name: file.name })}
                onClick={() => remove(file)}
              >
                <Icon name="trash-2" />
              </button>
            ) : null}
          </AttachmentCard>
        ))}
      </div>
    </section>
  ) : null;
}
