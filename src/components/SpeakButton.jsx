import { speakKorean } from '../utils/speech.js';
import IllustrationIcon from './IllustrationIcon.jsx';

export default function SpeakButton({ text, label = '안내 다시 듣기', className = '' }) {
  return (
    <button
      type="button"
      onClick={() => speakKorean(text)}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-full border-2 border-sky-200 bg-white px-5 py-2 text-base font-black text-sky-800 shadow-sm transition hover:bg-sky-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-200 ${className}`}
    >
      <IllustrationIcon name="hint" size="sm" decorative className="!border-0 !bg-transparent !p-0 !shadow-none" />
      {label}
    </button>
  );
}
