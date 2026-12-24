import BigButton from '../ui/BigButton.jsx';
import { avatarUrl } from '../ui/avatarArt.js';

const WHERE = { busRide: '버스 안', busStop: '정류장', walk: '동네 길' };

/** 지난번에 하던 연습이 있을 때: 이어서 할까, 처음부터 할까 */
export default function ResumeScreen({ student, scene, reveal, onFresh, onResume }) {
  return (
    <main className="title-screen title-screen--card">
      {student && <img className="title-screen__who" src={avatarUrl(student.avatar, 'portrait')} alt="" draggable="false" />}
      <p className="title-screen__kicker">{student?.nickname}</p>
      <h1 className="title-screen__title">이어서 할까요?</h1>
      <p className="title-screen__body" style={{ marginBottom: '1.4em' }}>
        지난번에 {WHERE[scene] ?? '연습 중간'}에서 멈췄어요.
      </p>
      <div style={{ display: 'flex', gap: '1.25em' }}>
        <BigButton variant="ghost" ariaLabel="처음부터 하기" onPress={onFresh}>처음부터</BigButton>
        <BigButton ariaLabel="이어서 하기" reveal={reveal} onPress={onResume}>이어서 하기</BigButton>
      </div>
    </main>
  );
}
