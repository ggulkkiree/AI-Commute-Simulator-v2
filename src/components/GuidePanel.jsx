import SafeImage from './SafeImage.jsx';
import SpeakButton from './SpeakButton.jsx';
import { imageAssets } from '../data/imageAssets.js';

export default function GuidePanel({
  children,
  text,
  showMascot = true,
  showTts = false,
  compact = false,
  className = '',
}) {
  const guidance = text ?? children;

  return (
    <aside
      className={`ui-panel ui-panel--blue flex items-center gap-[clamp(10px,1vw,18px)] ${
        compact ? 'p-[1.1%]' : 'p-[1.5%]'
      } ${className}`}
    >
      {showMascot ? (
        <SafeImage
          src={imageAssets.mascot.guide}
          decorative
          className={`${compact ? 'h-16 w-16' : 'h-[clamp(68px,7vw,118px)] w-[clamp(68px,7vw,118px)]'} shrink-0 object-contain`}
          fallbackClassName={`${compact ? 'h-16 w-16' : 'h-[clamp(68px,7vw,118px)] w-[clamp(68px,7vw,118px)]'} shrink-0 rounded-full bg-sky-100`}
        />
      ) : null}
      <div className="min-w-0 flex-1">
        <p className="mini-label">AI 안내</p>
        <div className="screen-copy mt-1 text-slate-800">{guidance}</div>
      </div>
      {showTts && typeof guidance === 'string' ? (
        <SpeakButton
          className="!min-h-12 shrink-0 !px-3 !py-2 !text-sm"
          text={guidance}
          label="듣기"
        />
      ) : null}
    </aside>
  );
}
