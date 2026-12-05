// v3 뼈대: 화면 전환은 라우터 없이 상태로 한다 (ARCHITECTURE.md).
// 지금은 시작 화면만 있다. 장면들은 M2 이후에 붙는다.
export default function App() {
  return (
    <div className="stage" role="application" aria-label="햇살시 출근 시뮬레이터">
      <main className="title-screen">
        <p className="title-screen__kicker">햇살시 출근 시뮬레이터</p>
        <h1 className="title-screen__title">v3 준비 중</h1>
        <p className="title-screen__body">
          기획서와 GOAL.md의 마일스톤 순서대로 만들고 있어요.
        </p>
      </main>
    </div>
  );
}
