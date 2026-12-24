import { createContext, useContext } from 'react';

/** 장면이 멈춰 있나 (잠시 쉬기·내 카드·선생님 화면·화면 꺼짐). 다음으로 넘어가는 시계는 이것을 보고 기다림 */
export const PausedContext = createContext(false);
export const usePaused = () => useContext(PausedContext);
