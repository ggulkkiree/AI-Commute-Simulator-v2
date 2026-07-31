export function speakKorean(
  text,
  { rate = 0.9, onEnd, onError } = {},
) {
  if (
    typeof window === 'undefined' ||
    !('speechSynthesis' in window) ||
    !text
  ) {
    return false;
  }

  try {
    const SpeechUtterance = window.SpeechSynthesisUtterance;
    if (typeof SpeechUtterance !== 'function') {
      onError?.();
      return false;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechUtterance(String(text));
    utterance.lang = 'ko-KR';
    utterance.rate = rate;
    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onError?.();
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    onError?.();
    return false;
  }
}

export function stopKoreanSpeech() {
  if (
    typeof window === 'undefined' ||
    !('speechSynthesis' in window)
  ) {
    return;
  }
  window.speechSynthesis.cancel();
}
