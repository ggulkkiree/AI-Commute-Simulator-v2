import { useEffect, useState } from 'react';
import SafeImage from './SafeImage.jsx';
import SpeakButton from './SpeakButton.jsx';
import { imageAssets } from '../data/imageAssets.js';

export default function AIHintCharacter({
  message,
  label = 'AI에게 힌트 듣기',
  tts = false,
  autoOpen = false,
  imageVisible = true,
  onOpen,
  onClose,
  className = '',
}) {
  const [open, setOpen] = useState(autoOpen);

  useEffect(() => {
    setOpen(autoOpen);
  }, [autoOpen, message]);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) onOpen?.();
    else onClose?.();
  };

  return (
    <div className={`ai-hint-character ${className}`}>
      {open ? (
        <div className="ai-hint-character__bubble" role="status">
          <p>{message}</p>
          <div className="mt-3 flex items-center justify-end gap-2">
            {tts ? (
              <SpeakButton
                text={message}
                label="듣기"
                className="!min-h-10 !px-3 !py-1 !text-sm"
              />
            ) : null}
            <button
              type="button"
              className="rounded-full bg-slate-800 px-3 py-2 text-sm font-black text-white"
              onClick={toggle}
            >
              닫기
            </button>
          </div>
        </div>
      ) : null}
      <button
        type="button"
        className={`ai-hint-character__button ${open ? 'is-open' : ''}`}
        aria-expanded={open}
        aria-label={label}
        onClick={toggle}
      >
        {imageVisible ? (
          <SafeImage
            src={imageAssets.mascot.guide}
            decorative
            className="h-full w-full object-contain"
            fallbackClassName="h-full w-full rounded-full bg-sky-100"
          />
        ) : null}
        <span>도움</span>
      </button>
    </div>
  );
}
