import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { build } from 'esbuild';
import { renderToStaticMarkup } from 'react-dom/server';
import { boardIcons } from './icons.mjs';

const sprite = '/assets/img/marathon/icons.svg';
const renderer = await build({
    entryPoints: [fileURLToPath(new URL('BoardIcon.jsx', import.meta.url))],
    format: 'cjs',
    write: false,
});
const context = {
    document: { getElementById: () => ({ dataset: { iconSprite: sprite } }) },
    module: {},
    require: createRequire(import.meta.url),
};
vm.runInNewContext(renderer.outputFiles[0].text, context);
const { boardIcon } = context.module.exports;

test('all board actions have a shared symbol or their own drawing glyph', async () => {
    const svg = await readFile(new URL('../../static/img/marathon/icons.svg', import.meta.url), 'utf8');
    const symbols = new Set([...svg.matchAll(/<symbol id="([^"]+)"/g)].map(match => match[1]));
    for (const [name, glyph] of Object.entries(boardIcons)) {
        if (glyph === null) {
            assert.match(name, /^(WelcomeScreen|ExcalLogo|Github|Discord|XBrand|mermaidLogo|OpenAI|youtube)/);
            continue;
        }
        const html = renderToStaticMarkup(boardIcon(name, glyph));
        assert.ok(html.includes('aria-hidden="true"'));
        assert.ok(html.includes('fill="currentColor"'));
        if (glyph.startsWith('M')) {
            assert.ok(html.includes(`d="${glyph}"`), name);
        } else {
            assert.ok(symbols.has(glyph), name);
            assert.ok(html.includes(`href="${sprite}#${glyph}"`), name);
        }
    }
});

test('the start and end previews keep opposite orientations for arrowheads', () => {
    for (const id of ['ArrowheadArrowIcon', 'ArrowheadDiamondIcon', 'ArrowheadCrowfootIcon']) {
        const preview = flip => renderToStaticMarkup(boardIcon(id, boardIcons[id], flip));
        assert.match(preview(true), /scale\(-1 1\)/);
        assert.doesNotMatch(preview(false), /scale\(-1 1\)/);
    }
});
