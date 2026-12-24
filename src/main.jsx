import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import SafeStage from './ui/SafeStage.jsx';
import { loadPaint } from './ui/avatarPaint.js';
import { preloadPics } from './ui/preload.js';
import './styles/tokens.css';
import './styles/base.css';

loadPaint(import.meta.env.BASE_URL); // 캐릭터 그림 (앱 안의 파일). 다 읽으면 화면이 저절로 바뀜
const pics = () => setTimeout(preloadPics, 100); // 카드 그림들은 첫 화면의 그림을 다 받은 다음에 뒤에서
if (document.readyState === 'complete') pics(); else window.addEventListener('load', pics, { once: true });

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <SafeStage><App /></SafeStage>
  </StrictMode>,
);
