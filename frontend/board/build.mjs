import * as esbuild from 'esbuild';
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { boardIcons } from './icons.mjs';
const cwd = path.dirname(fileURLToPath(import.meta.url));
const outdir = path.resolve(cwd, '../../static/vendor/board');
await mkdir(outdir, {recursive: true});

// Excalidraw 0.18.1 ships its icons inside one precompiled module. Match
// production declarations to the readable names shipped in its dev build.
// Check the exact section before relying on its order or minified identifiers.
async function applyBoardIcons(source, filename) {
    const dev = await readFile(path.resolve(path.dirname(filename), '../dev/chunk-4FTI6OG3.js'), 'utf8');
    const names = [...dev.matchAll(/^var (\w+) = (?:createIcon|React\.memo)\(/gm)].map(match => match[1]);
    const start = source.indexOf(',lx=R(');
    const end = source.indexOf(';var Fr={', start);
    const icons = source.slice(start, end);
    const hash = createHash('sha256').update(icons).digest('hex');
    if (hash !== '84d9c454cb4a293dc0d175df44aec551f01e4b3c7a63f92332eb751ba62d3d3a') {
        throw new Error('Review Excalidraw icon declarations after dependency update');
    }
    let index = 0;
    const declarations = /,([\w$]+)=(R|Ve\.memo)\(.*?\)(?=,[\w$]+=|$)/gs;
    const themed = icons.replace(declarations, (original, variable, factory) => {
        const name = names[index++];
        const glyph = boardIcons[name];
        if (glyph === null) return original; // Logos and welcome illustrations.
        if (!glyph) throw new Error(`Missing board icon: ${name}`);
        const args = `${JSON.stringify(name)},${JSON.stringify(glyph)}`;
        const render = factory === 'R'
            ? `ancoreBoardIcon(${args})`
            : `Ve.memo(({flip})=>ancoreBoardIcon(${args}, flip))`;
        return `,${variable}=/* @__PURE__ */ ${render}`;
    });
    if (index !== names.length || index !== Object.keys(boardIcons).length) {
        throw new Error('Excalidraw icon catalogs differ');
    }
    const renderer = JSON.stringify(path.join(cwd, 'BoardIcon.jsx'));
    return `import { boardIcon as ancoreBoardIcon } from ${renderer};\n`
        + source.slice(0, start) + themed + source.slice(end);
}

let localFontFallbacks = 0;
// Excalidraw 0.18.1 adds its CDN to every FontFace even with a local asset path.
// Keep the fallback local as well, so the browser never attempts remote fonts.
const localAssets = { name: 'local-excalidraw-assets', setup(build) {
    build.onLoad({filter: /chunk-K2UTITRG\.js$/}, async args => {
        const original = await readFile(args.path, 'utf8');
        const remote = '`https://esm.sh/${M.PKG_NAME?`${M.PKG_NAME}@${M.PKG_VERSION}`:"@excalidraw/excalidraw"}/dist/prod/`';
        if (!original.includes(remote)) throw new Error('Review Excalidraw font fallback after dependency update');
        localFontFallbacks++;
        const source = await applyBoardIcons(original, args.path);
        return {contents: source.replace(remote, 'new URL(window.EXCALIDRAW_ASSET_PATH, window.location.origin).href'), loader: 'js'};
    });
}};
const result = await esbuild.build({absWorkingDir: cwd, entryPoints: {board: 'entry.js'}, bundle: true,
    plugins: [localAssets], format: 'esm', splitting: true, minify: true, outdir, target: ['es2020'], conditions: ['production'],
    define: {'process.env.NODE_ENV': '"production"'}, loader: {'.woff2': 'file', '.woff': 'file', '.ttf': 'file'},
    chunkNames: 'chunks/[name]-[hash]', assetNames: 'assets/[name]-[hash]', metafile: true, logLevel: 'warning'});
if (localFontFallbacks !== 1) throw new Error('Expected one local font fallback patch');
await cp(path.join(cwd, 'node_modules/@excalidraw/excalidraw/dist/prod/fonts'), path.join(outdir, 'fonts'), {recursive: true});
// Keep all bundled third-party license notices alongside the build.
let licenses = 'Ancore Board — dependencies and licenses\n';
for (const entry of await readdir(path.join(cwd, 'node_modules/.pnpm'))) {
    const dir = path.join(cwd, 'node_modules/.pnpm', entry, 'node_modules');
    try {
        for (const name of await readdir(dir)) {
            if (name.startsWith('.')) continue;
            const paths = name.startsWith('@') ? (await readdir(path.join(dir, name))).map(sub => path.join(dir, name, sub)) : [path.join(dir, name)];
            for (const folder of paths) {
                const pkg = JSON.parse(await readFile(path.join(folder, 'package.json'), 'utf8'));
                for (const file of await readdir(folder)) {
                    if (/^(licen[sc]e|copying|notice)(\.|$)/i.test(file)) {
                        try { licenses += `\n\n${pkg.name} ${pkg.version}\n${await readFile(path.join(folder, file), 'utf8')}`; } catch {}
                    }
                }
            }
        }
    } catch {}
}
await writeFile(path.join(outdir, 'THIRD_PARTY_LICENSES.txt'), licenses);
await writeFile(path.join(outdir, 'build.json'), JSON.stringify({excalidraw: '0.18.1', outputs: Object.keys(result.metafile.outputs).length}));
console.log('Built local board assets in static/vendor/board');
