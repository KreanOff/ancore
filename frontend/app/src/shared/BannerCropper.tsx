import { t } from './i18n';
import { type KeyboardEvent, type PointerEvent, useEffect, useId, useRef, useState } from 'react';
import { Icon } from './Icon';
import {
  bannerCropStyle,
  MAX_BANNER_ZOOM,
  MIN_BANNER_ZOOM,
  moveBannerCrop,
  zoomBannerCrop,
  sameBannerCrop,
  type BannerCrop,
  type BannerSize,
} from './banner-crop';

interface Drag {
  pointerId: number;
  startX: number;
  startY: number;
  crop: BannerCrop;
  image: BannerSize;
  stage: BannerSize;
}

function stageSize(element: HTMLElement): BannerSize {
  const rect = element.getBoundingClientRect();
  // Exclude the border while retaining the scale applied by the shared shell.
  return {
    width: element.offsetWidth ? (rect.width * element.clientWidth) / element.offsetWidth : 0,
    height: element.offsetHeight ? (rect.height * element.clientHeight) / element.offsetHeight : 0,
  };
}

export default function BannerCropper({
  src,
  crop,
  disabled,
  onChange,
  onImageError,
  onReadyChange,
}: {
  src: string;
  crop: BannerCrop;
  disabled: boolean;
  onChange: (crop: BannerCrop) => void;
  onImageError: () => void;
  onReadyChange: (ready: boolean) => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const drag = useRef<Drag | null>(null);
  const [dragging, setDragging] = useState(false);
  const [loaded, setLoaded] = useState<(BannerSize & { src: string }) | null>(null);
  const natural = loaded?.src === src ? loaded : null;
  const ready = Boolean(natural);
  const active = !disabled && ready;
  const id = useId();

  function readImage(element: HTMLImageElement) {
    if (image.current !== element || !element.naturalWidth || !element.naturalHeight) return;
    setLoaded({ src, width: element.naturalWidth, height: element.naturalHeight });
  }

  useEffect(() => {
    const element = image.current;
    if (element?.complete && element.naturalWidth) readImage(element);
  }, [src]);

  useEffect(() => onReadyChange(ready), [ready, onReadyChange]);
  useEffect(() => {
    setDragging(false);
    return () => {
      const current = drag.current;
      drag.current = null;
      if (current && stage.current?.hasPointerCapture(current.pointerId))
        stage.current.releasePointerCapture(current.pointerId);
    };
  }, [src, active]);

  function endDrag() {
    const current = drag.current;
    drag.current = null;
    setDragging(false);
    if (current && stage.current?.hasPointerCapture(current.pointerId))
      stage.current.releasePointerCapture(current.pointerId);
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (!active || !natural || !stage.current || event.button !== 0 || drag.current) return;
    event.preventDefault();
    stage.current.focus({ preventScroll: true });
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      crop,
      image: natural,
      stage: stageSize(stage.current),
    };
    stage.current.setPointerCapture(event.pointerId);
    setDragging(true);
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!active || !current || event.pointerId !== current.pointerId) return;
    const next = moveBannerCrop(
      current.crop,
      current.image,
      current.stage,
      event.clientX - current.startX,
      event.clientY - current.startY,
    );
    if (!sameBannerCrop(next, crop)) onChange(next);
  }

  function moveWithKeyboard(event: KeyboardEvent<HTMLDivElement>) {
    if (
      !active ||
      !natural ||
      !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)
    )
      return;
    event.preventDefault();
    endDrag();
    const amount = event.shiftKey ? 40 : 10;
    const next = moveBannerCrop(
      crop,
      natural,
      stageSize(event.currentTarget),
      event.key === 'ArrowLeft' ? -amount : event.key === 'ArrowRight' ? amount : 0,
      event.key === 'ArrowUp' ? -amount : event.key === 'ArrowDown' ? amount : 0,
    );
    if (!sameBannerCrop(next, crop)) onChange(next);
  }

  function zoom(value: number, anchor?: { x: number; y: number }) {
    if (!active || !natural || !stage.current) return;
    endDrag();
    const next = zoomBannerCrop(crop, natural, stageSize(stage.current), value, anchor);
    if (!sameBannerCrop(next, crop)) onChange(next);
  }

  useEffect(() => {
    const frame = stage.current;
    const surface = frame?.parentElement;
    if (!frame || !surface || !active) return;
    function wheel(event: WheelEvent) {
      if (!event.deltaY || !frame) return;
      event.preventDefault();
      const rect = frame.getBoundingClientRect();
      const size = stageSize(frame);
      zoom(crop.zoom - Math.sign(event.deltaY) * 0.08, {
        x: event.clientX - rect.left - (rect.width - size.width) / 2,
        y: event.clientY - rect.top - (rect.height - size.height) / 2,
      });
    }
    // React's wheel listeners are passive, so use a local listener to keep the dialog still.
    surface.addEventListener('wheel', wheel, { passive: false });
    return () => surface.removeEventListener('wheel', wheel);
  }, [active, crop, natural, onChange]);

  return (
    <div className="profile-photo-cropper contacts-photo-editor-cropper profile-banner-cropper">
      <div
        className={
          'profile-photo-crop-stage contacts-photo-editor-stage profile-banner-crop-surface' +
          (dragging ? ' is-dragging' : '')
        }
        onPointerDown={startDrag}
      >
        <div
          ref={stage}
          className="profile-photo-crop-canvas profile-banner-preview profile-banner-crop-stage"
          role="group"
          aria-label={t('Kadr banera')}
          aria-describedby={id + '-instructions'}
          aria-disabled={!active}
          tabIndex={active ? 0 : -1}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onLostPointerCapture={endDrag}
          onKeyDown={moveWithKeyboard}
        >
          <img
            key={src}
            ref={image}
            className="profile-banner-image"
            src={src}
            alt={t('Podgląd banera')}
            draggable={false}
            style={bannerCropStyle(crop)}
            onLoad={(event) => readImage(event.currentTarget)}
            onError={(event) => {
              if (event.currentTarget !== image.current) return;
              setLoaded(null);
              onImageError();
            }}
          />
        </div>
      </div>
      <p className="u-sr-only" id={id + '-instructions'}>
        {t(
          'Przeciągnij obraz, aby wybrać fragment. Użyj suwaka lub kółka myszy, aby przybliżyć. Obraz możesz też przesuwać strzałkami. Przytrzymaj Shift, aby przesuwać szybciej.',
        )}
      </p>
      <div className="profile-photo-zoom-controls contacts-photo-editor-zoom">
        <button
          type="button"
          className="profile-photo-zoom-button"
          aria-label={t('Pomniejsz obraz')}
          disabled={!active || crop.zoom <= MIN_BANNER_ZOOM}
          onClick={() => zoom(crop.zoom - 0.15)}
        >
          <Icon name="minus" />
        </button>
        <input
          id={id + '-zoom'}
          type="range"
          className="profile-photo-zoom-range"
          aria-label={t('Powiększenie obrazu')}
          min={MIN_BANNER_ZOOM}
          max={MAX_BANNER_ZOOM}
          step={0.01}
          value={crop.zoom}
          aria-valuetext={`${Math.round(crop.zoom * 100)}%`}
          disabled={!active}
          onChange={(event) => zoom(Number(event.currentTarget.value))}
        />
        <button
          type="button"
          className="profile-photo-zoom-button"
          aria-label={t('Powiększ obraz')}
          disabled={!active || crop.zoom >= MAX_BANNER_ZOOM}
          onClick={() => zoom(crop.zoom + 0.15)}
        >
          <Icon name="plus" />
        </button>
      </div>
    </div>
  );
}
