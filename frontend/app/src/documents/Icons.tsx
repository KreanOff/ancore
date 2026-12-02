// Geometry matches documents/includes/{file_icon_shape,folder_icon,drive_icon}.html.
import type { CSSProperties } from 'react';

export function FileIcon({ variant = 'generic' }: { variant?: string }) {
  return (
    <svg
      className={'documents-type-icon documents-type-icon--' + variant}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width="24"
      height="24"
      aria-hidden="true"
      focusable="false"
    >
      <path
        className="documents-type-icon__paper"
        fill="#e8edf4"
        d="M21 4h19l16 16v33a7 7 0 0 1-7 7H21a7 7 0 0 1-7-7V11a7 7 0 0 1 7-7Z"
      />
      <path className="documents-type-icon__fold" fill="#bdcadd" d="M40 4v9a7 7 0 0 0 7 7h9Z" />
      <rect
        className="documents-type-icon__badge"
        fill="#c4d2e3"
        x="4"
        y="28"
        width="40"
        height="32"
        rx="12"
      />
      <g className="documents-type-icon__mark" fill="#4d6079">
        {variant === 'word' ? (
          <>
            <rect x="12" y="36" width="24" height="4" rx="2" />
            <rect x="12" y="43" width="24" height="3" rx="1.5" opacity=".8" />
            <rect x="12" y="49" width="16" height="3" rx="1.5" opacity=".8" />
          </>
        ) : null}
        {variant === 'excel' ? (
          <>
            <path
              fillRule="evenodd"
              d="M14 35h20a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H14a2 2 0 0 1-2-2V37a2 2 0 0 1 2-2Zm1 6v3h5v-3Zm8 0v3h10v-3Zm-8 6v3h5v-3Zm8 0v3h10v-3Z"
            />
          </>
        ) : null}
        {variant === 'powerpoint' ? (
          <>
            <path d="M23 35a9 9 0 1 0 9 9h-9Z" />
            <path opacity=".65" d="M26 33v8h8a8 8 0 0 0-8-8Z" />
          </>
        ) : null}
        {variant === 'pdf' ? (
          <>
            <path
              fillRule="evenodd"
              d="M10 38h4a4 4 0 0 1 0 8h-1v4h-3Zm3 3v2h1a1 1 0 0 0 0-2Zm7-3h4a6 6 0 0 1 0 12h-4Zm3 3v6h1a3 3 0 0 0 0-6Z"
            />
            <path d="M32 38h7v3h-4v2h3v3h-3v4h-3Z" />
          </>
        ) : null}
        {variant === 'image' ? (
          <>
            <circle cx="30" cy="39" r="3" />
            <path d="m11 52 9-13 7 9 4-5 7 9Z" />
          </>
        ) : null}
        {variant === 'archive' ? (
          <>
            <path d="M20 29h4v5h-4Zm4 5h4v5h-4Zm-4 5h4v5h-4Z" />
            <path
              fillRule="evenodd"
              d="M20 44h8a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Zm1 4v4h6v-4Z"
            />
          </>
        ) : null}
        {variant === 'audio' ? (
          <>
            <path d="M20 36v11a5 4 0 1 0 3 3V41l9-2v6a5 4 0 1 0 3 3V33Z" />
          </>
        ) : null}
        {variant === 'video' ? (
          <>
            <path d="M18 36a2 2 0 0 1 3-1.7l13 8a2 2 0 0 1 0 3.4l-13 8a2 2 0 0 1-3-1.7Z" />
          </>
        ) : null}
        {variant === 'code' ? (
          <>
            <path d="m18 36-8 8 8 8 2.5-2.5L15 44l5.5-5.5Zm12 0-2.5 2.5L33 44l-5.5 5.5L30 52l8-8Z" />
          </>
        ) : null}
        {variant === 'board' ? (
          <>
            <rect x="12" y="36" width="9" height="9" rx="2" />
            <circle cx="31" cy="40.5" r="4.5" opacity=".75" />
            <path d="m24 44 7 10H17Z" />
          </>
        ) : null}
        {variant === 'text' ? (
          <>
            <path d="M13 36h22v4h-9v13h-4V40h-9Z" />
          </>
        ) : null}
        {![
          'word',
          'excel',
          'powerpoint',
          'pdf',
          'image',
          'archive',
          'audio',
          'video',
          'code',
          'board',
          'text',
        ].includes(variant) ? (
          <>
            <rect x="15" y="36" width="18" height="3" rx="1.5" />
            <rect x="15" y="43" width="18" height="3" rx="1.5" />
            <rect x="15" y="50" width="11" height="3" rx="1.5" />
          </>
        ) : null}
      </g>
    </svg>
  );
}

export function DriveIcon({ color = '#4285d4' }: { color?: string }) {
  const style = { '--documents-icon-color': color } as CSSProperties;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width="24"
      height="24"
      style={style}
      className={'documents-drive-icon'}
      aria-hidden="true"
      focusable="false"
    >
      <rect
        className="documents-drive-icon__shell"
        fill="#73a4dd"
        x="10"
        y="4"
        width="44"
        height="56"
        rx="9"
      />
      <rect
        className="documents-drive-icon__well"
        fill="#cfe0f4"
        x="15"
        y="9"
        width="34"
        height="40"
        rx="6"
      />
      <circle className="documents-drive-icon__platter" fill="#f0f5fc" cx="32" cy="25" r="13" />
      <g className="documents-drive-icon__detail" fill="#335d91">
        <circle cx="32" cy="25" r="3.5" />
        <path d="M36 29l9 9a4 4 0 1 1-6 5l-5-12a1.4 1.4 0 0 1 2-2Z" />
        <circle cx="20" cy="54" r="2" />
      </g>
    </svg>
  );
}

export function FolderIcon({
  color = '#ffd855',
  filled = false,
}: {
  color?: string;
  filled?: boolean;
}) {
  const style = {
    '--documents-icon-color': color,
    '--documents-folder-tab':
      color === '#ffd855' ? '#ffb41f' : `color-mix(in srgb, ${color} 82%, #000)`,
  } as CSSProperties;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width="24"
      height="24"
      style={style}
      className={'documents-folder-icon documents-folder-icon--' + (filled ? 'filled' : 'empty')}
      aria-hidden="true"
      focusable="false"
    >
      <path
        className="documents-folder-icon__back"
        fill="#ffb41f"
        d="M5 19a7 7 0 0 1 7-7h11a6 6 0 0 1 4.2 1.8l4.2 4.2H52a7 7 0 0 1 7 7v22a9 9 0 0 1-9 9H14a9 9 0 0 1-9-9Z"
      />
      {filled ? (
        <>
          <rect
            className="documents-folder-icon__paper"
            fill="#fff5da"
            x="17"
            y="12"
            width="34"
            height="31"
            rx="5"
          />
          <rect fill="#fff" x="11" y="20" width="35" height="24" rx="5" />
          <path
            className="documents-folder-icon__cover"
            fill="#ffe17a"
            d="M9 33h46a6 6 0 0 1 5.9 7l-2 9a9 9 0 0 1-8.8 7H13.9a9 9 0 0 1-8.8-7l-2-9A6 6 0 0 1 9 33Z"
          />
        </>
      ) : (
        <path
          className="documents-folder-icon__cover"
          fill="#ffe17a"
          d="M5 27h54v20a9 9 0 0 1-9 9H14a9 9 0 0 1-9-9Z"
        />
      )}
    </svg>
  );
}
