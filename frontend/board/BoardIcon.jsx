import React from 'react';

const sprite = document.getElementById('board-root').dataset.iconSprite;

// Excalidraw expects a ready React element for most buttons and memoized
// components for a few controls, including reversible arrowhead previews.
export function boardIcon(name, glyph, flip = false) {
    return (
        <svg data-marathon={name} viewBox="0 0 24 24" aria-hidden="true" focusable="false" role="img">
            <g fill="currentColor" stroke="none" transform={flip ? 'translate(24 0) scale(-1 1)' : undefined}>
                {glyph.startsWith('M')
                    ? <path fillRule="evenodd" d={glyph} />
                    : <use href={`${sprite}#${glyph}`} />}
            </g>
        </svg>
    );
}
