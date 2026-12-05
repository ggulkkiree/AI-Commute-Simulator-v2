import { useEffect, useState } from 'react';
import IllustrationIcon from './IllustrationIcon.jsx';
import SafeImage from './SafeImage.jsx';
import StudentVisual from './StudentVisual.jsx';
import { imageAssets } from '../data/imageAssets.js';

const toneClasses = {
  blue: 'border-sky-300 bg-sky-50 text-sky-800',
  orange: 'border-amber-300 bg-amber-50 text-amber-800',
  green: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  rose: 'border-rose-300 bg-rose-50 text-rose-800',
};

const expressionEmoji = {
  surprised: '😮',
  disappointed: '😟',
  puzzled: '🤔',
  thoughtful: '🙂',
  calm: '🙂',
  confident: '😊',
  relieved: '😌',
  joyful: '😄',
};

export default function IncidentVisualStage({ visual, student, summary }) {
  const beats = visual.beats ?? [];
  const [activeBeat, setActiveBeat] = useState(0);
  const currentFrame =
    visual.studentFrames?.[activeBeat] ??
    visual.studentFrames?.[visual.studentFrames.length - 1] ?? {
      pose: 'standing',
      outfit: 'workwear',
      expression: 'calm',
    };
  const foregroundLayers = visual.foregroundLayers ?? [];

  useEffect(() => {
    setActiveBeat(0);
    if (beats.length < 2) return undefined;
    const interval = window.setInterval(() => {
      setActiveBeat((index) => Math.min(beats.length - 1, index + 1));
    }, 1350);
    return () => window.clearInterval(interval);
  }, [beats.length, visual.title]);

  return (
    <div className="absolute inset-0">
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/55 via-transparent to-sky-950/20" />

      <div className="absolute left-[5%] top-[5%] z-20 max-w-[56%] rounded-[1.8rem] border-2 border-white/80 bg-slate-950/76 px-[2.2%] py-[1.5%] text-white shadow-2xl backdrop-blur-md">
        <p className="text-[clamp(11px,.78vw,14px)] font-black tracking-[.13em] text-sky-200">
          오늘의 대표 장면
        </p>
        <div className="mt-2 flex items-center gap-4">
          <IllustrationIcon name={visual.icon} size="lg" decorative />
          <div>
            <h1 className="text-[clamp(29px,2.65vw,49px)] font-black leading-tight">
              {visual.title}
            </h1>
            <p className="mt-2 text-[clamp(13px,1vw,18px)] font-bold leading-relaxed text-slate-100">
              {visual.description}
            </p>
          </div>
        </div>
      </div>

      <div className="absolute right-[4%] top-[6%] z-20 grid grid-cols-2 gap-2 rounded-[1.35rem] border-2 border-white/75 bg-white/92 p-3 shadow-xl backdrop-blur">
        <div className="rounded-xl bg-sky-50 px-4 py-2 text-center">
          <p className="text-xs font-black text-slate-500">출근 시각</p>
          <p className="text-xl font-black text-slate-950">{summary?.targetArrivalTime ?? '--:--'}</p>
        </div>
        <div className="rounded-xl bg-orange-50 px-4 py-2 text-center">
          <p className="text-xs font-black text-slate-500">실제 도착</p>
          <p className="text-xl font-black text-slate-950">{summary?.actualArrivalTime ?? '--:--'}</p>
        </div>
      </div>

      <div className="absolute bottom-[22%] left-[4%] z-20 rounded-2xl border-2 border-white/80 bg-white/88 px-5 py-3 shadow-xl backdrop-blur">
        <p className="text-xs font-black text-blue-700">도착 장소</p>
        <p className="text-[clamp(22px,1.8vw,32px)] font-black text-slate-950">본앤하이리</p>
      </div>

      <div
        className="absolute bottom-[11%] left-[23%] z-10 h-[56%] w-[22%] transition-transform duration-700"
        style={{ transform: `translateX(${activeBeat * 5}px)` }}
      >
        <StudentVisual
          student={student}
          pose={currentFrame.pose}
          outfit={currentFrame.outfit}
          expression={currentFrame.expression}
          className="h-full w-full drop-shadow-2xl"
        />
        <span
          className="absolute right-[5%] top-[6%] flex h-14 w-14 items-center justify-center rounded-full border-4 border-white bg-white/95 text-3xl shadow-xl"
          aria-label={`학생 표정: ${currentFrame.expression}`}
        >
          {expressionEmoji[currentFrame.expression] ?? '🙂'}
        </span>
      </div>

      <SafeImage
        src={imageAssets.mascot.guide}
        label="AI 안내 로봇"
        className="absolute bottom-[25%] left-[42%] z-20 h-[21%] w-[11%] object-contain drop-shadow-xl"
        fallbackClassName="absolute bottom-[25%] left-[42%] z-20 flex h-[18%] w-[9%] items-center justify-center rounded-full bg-sky-100 text-4xl shadow-xl"
        fallbackContent="AI"
      />

      {foregroundLayers.length > 0 ? (
        <div
          className="absolute right-[4%] top-[28%] z-20 grid max-w-[26%] gap-2 rounded-[1.35rem] border-4 border-yellow-300 bg-white/90 p-3 shadow-[0_0_36px_rgba(253,224,71,.72)] backdrop-blur"
          data-spotlight-region={visual.spotlightRegion}
        >
          <p className="text-xs font-black tracking-wide text-slate-500">
            지금 확인할 곳
          </p>
          {foregroundLayers.map((layer) => (
            <div
              key={layer.id}
              className={`flex items-center gap-3 rounded-xl border-2 px-4 py-3 ${
                toneClasses[layer.tone] ?? toneClasses.blue
              }`}
            >
              <IllustrationIcon name={layer.icon} size="sm" decorative />
              <strong className="text-[clamp(13px,1vw,18px)] font-black">
                {layer.label}
              </strong>
            </div>
          ))}
        </div>
      ) : null}

      <div className="absolute bottom-[4%] left-[4%] right-[4%] z-30 grid grid-cols-3 gap-[1.2%] rounded-[1.6rem] border-2 border-white/80 bg-slate-950/82 p-[1.15%] text-white shadow-2xl backdrop-blur-md">
        {beats.map((beat, index) => (
          <div
            key={beat.id}
            className={`relative flex min-w-0 items-center gap-3 rounded-xl border-2 px-4 py-3 transition duration-500 ${
              toneClasses[beat.tone] ?? toneClasses.blue
            } ${index === activeBeat ? 'scale-[1.025] ring-4 ring-yellow-300 shadow-xl' : 'opacity-80'}`}
            aria-current={index === activeBeat ? 'step' : undefined}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-sm font-black text-slate-900 shadow">
              {index + 1}
            </span>
            <IllustrationIcon
              name={beat.icon}
              size="sm"
              className="shrink-0"
              decorative
            />
            <strong className="min-w-0 text-[clamp(13px,1vw,18px)] font-black leading-tight">
              {beat.label}
            </strong>
          </div>
        ))}
      </div>

      {visual.rewardEffect === 'confetti' ? (
        <div className="pointer-events-none absolute inset-0 z-10 opacity-70" aria-hidden="true">
          <span className="absolute left-[18%] top-[22%] text-4xl">✦</span>
          <span className="absolute right-[23%] top-[30%] text-3xl text-amber-300">✦</span>
          <span className="absolute right-[10%] top-[44%] text-5xl text-sky-200">✦</span>
        </div>
      ) : null}
    </div>
  );
}
