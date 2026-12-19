window.EXCALIDRAW_ASSET_PATH = document.getElementById('board-root').dataset.assets;
import('./board.jsx').catch(() => {
    const root = document.getElementById('board-root');
    root.textContent = root.dataset.error;
});
