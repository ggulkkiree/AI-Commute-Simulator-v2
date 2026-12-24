import './styles/all.js';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { loadParts } from './parts.js';
import SafeStage from './ui/SafeStage.jsx';
import { loadPaint } from './ui/avatarPaint.js';
import { preloadPics } from './ui/preload.js';

loadPaint(import.meta.env.BASE_URL); // 캐릭터 그림 (앱 안의 파일). 다 읽으면 화면이 저절로 바뀜
const rest = () => setTimeout(() => { loadParts(); preloadPics(); }, 100); // 나머지 화면의 코드와 카드 그림은 첫 화면이 다 뜬 다음에 뒤에서
if (document.readyState === 'complete') rest(); else window.addEventListener('load', rest, { once: true });

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <SafeStage><App /></SafeStage>
  </StrictMode>,
);
