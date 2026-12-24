import { Component, Fragment } from 'react';
import Stage from './Stage.jsx';
import BigButton from './BigButton.jsx';
import { BotSprite } from './Haebot.jsx';
import './safeStage.css';

// 한 장면이 잘못되어도 하얀 화면으로 끝나지 않게 (2026-12-24): 해봇과 단추 하나. 누르면 첫 화면부터 다시 — 저장된 기록은 그대로
export default class SafeStage extends Component {
  state = { broken: false, round: 0 };

  static getDerivedStateFromError() { return { broken: true }; }

  componentDidCatch(error, info) { console.error('장면이 멈췄어요', error, info?.componentStack); }

  render() {
    const { broken, round } = this.state;
    if (!broken) return <Fragment key={round}>{this.props.children}</Fragment>;
    return (
      <Stage>
        <main className="oops" data-testid="oops">
          <div className="oops__bot"><BotSprite pose="wave" /></div>
          <BigButton ariaLabel="처음 화면으로 가서 다시 하기" onPress={() => this.setState({ broken: false, round: round + 1 })}>↻ 다시 해요</BigButton>
        </main>
      </Stage>
    );
  }
}
