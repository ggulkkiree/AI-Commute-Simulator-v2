import { useEffect, useMemo, useRef, useState } from 'react';
import StudentVisual from './StudentVisual.jsx';
import {
  distanceBetween,
  getActiveDetourZone,
  getCheckpointIndex,
  getFacingDirection,
  getGoalDistance,
  getJoystickVector,
  moveWithCollisions,
  normalizeVector,
  worldPositionToPercent,
} from '../utils/navigation.js';
import { speakKorean, stopKoreanSpeech } from '../utils/speech.js';

const KEY_DIRECTION = {
  ArrowUp: 'up',
  w: 'up',
  W: 'up',
  ArrowDown: 'down',
  s: 'down',
  S: 'down',
  ArrowLeft: 'left',
  a: 'left',
  A: 'left',
  ArrowRight: 'right',
  d: 'right',
  D: 'right',
};

const SUPPORT_ORDER = {
  ga: 0,
  na: 1,
  da: 2,
};

function getKeyboardVector(pressedKeys) {
  return {
    x:
      (pressedKeys.has('right') ? 1 : 0) -
      (pressedKeys.has('left') ? 1 : 0),
    y:
      (pressedKeys.has('down') ? 1 : 0) -
      (pressedKeys.has('up') ? 1 : 0),
  };
}

function getLandmarkStyle(map, landmark) {
  return worldPositionToPercent(map, landmark);
}

function getRectangleStyle(map, rectangle) {
  return {
    left: `${(rectangle.x / map.world.width) * 100}%`,
    top: `${(rectangle.y / map.world.height) * 100}%`,
    width: `${(rectangle.width / map.world.width) * 100}%`,
    height: `${(rectangle.height / map.world.height) * 100}%`,
  };
}

export default function NavigationStage({
  map,
  student,
  supportProfileId = 'na',
  hintActive = false,
  onMove,
  onDetour,
  onComplete,
  className = '',
}) {
  const stageRef = useRef(null);
  const worldRef = useRef(null);
  const animationFrameRef = useRef(null);
  const lastFrameRef = useRef(null);
  const lastEmitRef = useRef(0);
  const lastCollisionMessageRef = useRef(0);
  const pressedKeysRef = useRef(new Set());
  const joystickVectorRef = useRef({ x: 0, y: 0 });
  const clickTargetRef = useRef(null);
  const positionRef = useRef({ ...map.start });
  const facingRef = useRef('right');
  const checkpointIndexRef = useRef(0);
  const activeDetourRef = useRef(null);
  const completedRef = useRef(false);
  const handlersRef = useRef({ onMove, onDetour, onComplete });

  const [position, setPosition] = useState({ ...map.start });
  const [facing, setFacing] = useState('right');
  const [isMoving, setIsMoving] = useState(false);
  const [message, setMessage] = useState(
    'WASD·방향키를 누르거나 지도에서 갈 곳을 눌러 움직여요.',
  );
  const [checkpointIndex, setCheckpointIndex] = useState(0);
  const [isNearGoal, setIsNearGoal] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [joystickVisual, setJoystickVisual] = useState({ x: 0, y: 0 });

  handlersRef.current = { onMove, onDetour, onComplete };

  const currentGuideTarget =
    map.guideCheckpoints?.[
      Math.min(checkpointIndex, (map.guideCheckpoints?.length ?? 1) - 1)
    ] ?? map.goal;
  const edgeArrowAngle =
    (Math.atan2(map.goal.y - position.y, map.goal.x - position.x) * 180) /
    Math.PI;
  const guidanceDistance = distanceBetween(position, currentGuideTarget);
  const guidanceAngle =
    (Math.atan2(
      currentGuideTarget.y - position.y,
      currentGuideTarget.x - position.x,
    ) *
      180) /
    Math.PI;
  const guidanceWidth = (guidanceDistance / map.world.width) * 100;

  useEffect(() => {
    const startPosition = { ...map.start };
    positionRef.current = startPosition;
    checkpointIndexRef.current = 0;
    activeDetourRef.current = null;
    completedRef.current = false;
    clickTargetRef.current = null;
    pressedKeysRef.current.clear();
    joystickVectorRef.current = { x: 0, y: 0 };
    setPosition(startPosition);
    setCheckpointIndex(0);
    facingRef.current = 'right';
    setFacing('right');
    setIsMoving(false);
    setIsNearGoal(false);
    setCompleted(false);
    setMessage(
      'WASD·방향키를 누르거나 지도에서 갈 곳을 눌러 움직여요.',
    );
    stageRef.current?.focus({ preventScroll: true });
  }, [map]);

  useEffect(() => {
    if (supportProfileId !== 'da') return undefined;
    speakKorean(map.ttsPrompt, { rate: 0.95 });
    return () => stopKoreanSpeech();
  }, [map.ttsPrompt, supportProfileId]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      const direction = KEY_DIRECTION[event.key];
      if (!direction || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      pressedKeysRef.current.add(direction);
      clickTargetRef.current = null;
      stageRef.current?.focus({ preventScroll: true });
    };
    const handleKeyUp = (event) => {
      const direction = KEY_DIRECTION[event.key];
      if (!direction) return;
      event.preventDefault();
      pressedKeysRef.current.delete(direction);
    };
    const clearInputs = () => {
      pressedKeysRef.current.clear();
      joystickVectorRef.current = { x: 0, y: 0 };
      setJoystickVisual({ x: 0, y: 0 });
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', clearInputs);
    document.addEventListener('visibilitychange', clearInputs);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', clearInputs);
      document.removeEventListener('visibilitychange', clearInputs);
    };
  }, []);

  useEffect(() => {
    const tick = (timestamp) => {
      if (lastFrameRef.current === null) {
        lastFrameRef.current = timestamp;
      }
      const deltaSeconds = Math.min(
        0.04,
        Math.max(0, (timestamp - lastFrameRef.current) / 1000),
      );
      lastFrameRef.current = timestamp;

      if (!completedRef.current) {
        const keyboardVector = getKeyboardVector(pressedKeysRef.current);
        const joystickVector = joystickVectorRef.current;
        let input =
          Math.hypot(keyboardVector.x, keyboardVector.y) > 0
            ? keyboardVector
            : joystickVector;

        if (
          Math.hypot(input.x, input.y) === 0 &&
          clickTargetRef.current
        ) {
          const deltaX =
            clickTargetRef.current.x - positionRef.current.x;
          const deltaY =
            clickTargetRef.current.y - positionRef.current.y;
          const targetDistance = Math.hypot(deltaX, deltaY);
          if (targetDistance <= 8) {
            clickTargetRef.current = null;
          } else {
            input = normalizeVector(deltaX, deltaY);
          }
        }

        const result = moveWithCollisions({
          map,
          position: positionRef.current,
          input,
          speed: map.speed,
          deltaSeconds,
          radius: map.playerRadius,
        });
        const movingNow = result.moved;

        if (movingNow) {
          positionRef.current = result.position;
          setPosition(result.position);
          const nextFacing = getFacingDirection(input, facingRef.current);
          if (nextFacing !== facingRef.current) {
            facingRef.current = nextFacing;
            setFacing(nextFacing);
          }
          setIsMoving(true);

          const nextCheckpointIndex = getCheckpointIndex(
            map,
            result.position,
            checkpointIndexRef.current,
          );
          if (nextCheckpointIndex !== checkpointIndexRef.current) {
            checkpointIndexRef.current = nextCheckpointIndex;
            setCheckpointIndex(nextCheckpointIndex);
            setMessage(
              `${map.guideCheckpoints[nextCheckpointIndex]?.label ?? map.goal.label} 쪽으로 계속 가요.`,
            );
          }

          const detourZone = getActiveDetourZone(map, result.position);
          if (detourZone?.id !== activeDetourRef.current) {
            activeDetourRef.current = detourZone?.id ?? null;
            if (detourZone) {
              setMessage(
                `${detourZone.label}에 들어왔어요. 지도를 보고 직접 돌아올 수 있어요.`,
              );
              handlersRef.current.onDetour?.(detourZone);
            }
          }

          const goalDistance = getGoalDistance(map, result.position);
          setIsNearGoal(goalDistance <= map.goal.proximityRadius);
          if (
            goalDistance <= map.goal.radius &&
            !completedRef.current
          ) {
            completedRef.current = true;
            setCompleted(true);
            setIsMoving(false);
            clickTargetRef.current = null;
            pressedKeysRef.current.clear();
            joystickVectorRef.current = { x: 0, y: 0 };
            setJoystickVisual({ x: 0, y: 0 });
            setMessage(`${map.goal.label}에 도착했어요!`);
            handlersRef.current.onComplete?.(map.goal);
          } else if (timestamp - lastEmitRef.current >= 160) {
            lastEmitRef.current = timestamp;
            handlersRef.current.onMove?.(result.position, {
              facing: nextFacing,
              input,
            });
          }
        } else {
          setIsMoving(false);
          if (
            result.collided &&
            timestamp - lastCollisionMessageRef.current >= 700
          ) {
            lastCollisionMessageRef.current = timestamp;
            setMessage(
              '건물이나 화단은 지나갈 수 없어요. 벽을 따라 움직여 보세요.',
            );
          }
        }
      }

      animationFrameRef.current = window.requestAnimationFrame(tick);
    };

    lastFrameRef.current = null;
    animationFrameRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (animationFrameRef.current !== null) {
        window.cancelAnimationFrame(animationFrameRef.current);
      }
      lastFrameRef.current = null;
    };
  }, [map]);

  const setClickTargetFromPointer = (event) => {
    if (completedRef.current || event.button > 0) return;
    if (event.target.closest('[data-navigation-control="true"]')) return;
    const bounds = worldRef.current?.getBoundingClientRect();
    if (!bounds) return;
    clickTargetRef.current = {
      x: ((event.clientX - bounds.left) / bounds.width) * map.world.width,
      y: ((event.clientY - bounds.top) / bounds.height) * map.world.height,
    };
    setMessage('누른 곳까지 걸어가요. 키보드나 조이스틱으로 방향을 바꿀 수 있어요.');
    stageRef.current?.focus({ preventScroll: true });
  };

  const updateJoystick = (event) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const joystick = getJoystickVector(event, bounds);
    setJoystickVisual(joystick.visual);
    joystickVectorRef.current = joystick.input;
    clickTargetRef.current = null;
  };

  const beginJoystick = (event) => {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    updateJoystick(event);
    stageRef.current?.focus({ preventScroll: true });
  };

  const endJoystick = (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    joystickVectorRef.current = { x: 0, y: 0 };
    setJoystickVisual({ x: 0, y: 0 });
  };

  const playerStyle = getLandmarkStyle(map, position);
  const supportLevel = SUPPORT_ORDER[supportProfileId] ?? SUPPORT_ORDER.na;
  const goalStyle = getLandmarkStyle(map, map.goal);
  const guideTargetStyle = getLandmarkStyle(map, currentGuideTarget);

  return (
    <div
      ref={stageRef}
      className={`navigation-stage ${className}`}
      tabIndex={0}
      aria-label={`${map.label}. ${map.objective}`}
      data-testid={`navigation-stage-${map.id}`}
    >
      <div className="navigation-stage__objective">
        <span>현재 목표</span>
        <strong>{map.objective}</strong>
      </div>

      <div
        ref={worldRef}
        className={`navigation-stage__world navigation-stage__world--${map.id}`}
        onPointerDown={setClickTargetFromPointer}
        aria-label={map.label}
      >
        {(map.roads ?? []).map((road) => (
          <div
            key={road.id}
            className="navigation-stage__road"
            style={{
              ...getRectangleStyle(map, {
                x: road.x - road.width / 2,
                y: road.y - road.height / 2,
                width: road.width,
                height: road.height,
              }),
              transform: `rotate(${road.rotation ?? 0}deg)`,
            }}
            aria-hidden="true"
          />
        ))}

        {(map.obstacles ?? []).map((obstacle) => (
          <div
            key={obstacle.id}
            className={`navigation-stage__obstacle navigation-stage__obstacle--${obstacle.id}`}
            data-obstacle-kind={obstacle.kind ?? 'building'}
            style={getRectangleStyle(map, obstacle)}
            aria-hidden="true"
          />
        ))}

        {(map.landmarks ?? [])
          .filter(
            (landmark) =>
              !landmark.minSupport ||
              supportLevel >= SUPPORT_ORDER[landmark.minSupport],
          )
          .map((landmark) => {
            const isHintTarget =
              hintActive && landmark.id === currentGuideTarget.id;
            return (
              <div
                key={landmark.id}
                className={[
                  'navigation-stage__landmark',
                  `is-${landmark.kind}`,
                  isHintTarget ? 'is-hint-target' : '',
                  isNearGoal && landmark.kind === 'goal-sign'
                    ? 'is-reacting'
                    : '',
                ].join(' ')}
                style={getLandmarkStyle(map, landmark)}
                data-landmark-id={landmark.id}
              >
                <span className="navigation-stage__landmark-marker">
                  {landmark.marker}
                </span>
                <strong>{landmark.label}</strong>
              </div>
            );
          })}

        <div
          className={`navigation-stage__goal-zone ${isNearGoal ? 'is-near' : ''} ${completed ? 'is-complete' : ''}`}
          style={goalStyle}
          aria-label={`${map.goal.label} 도착 영역`}
        >
          <span>{map.goal.marker}</span>
          <strong>{map.goal.label}</strong>
        </div>

        {supportProfileId === 'da' && !completed ? (
          <div
            className="navigation-stage__next-segment"
            style={{
              ...playerStyle,
              width: `${guidanceWidth}%`,
              transform: `rotate(${guidanceAngle}deg)`,
            }}
            aria-hidden="true"
          />
        ) : null}

        {hintActive ? (
          <>
            <div className="navigation-stage__hint-dimmer" aria-hidden="true" />
            <div
              className="navigation-stage__hint-spotlight"
              style={guideTargetStyle}
              role="status"
            >
              <span>다음에 확인할 곳</span>
              <strong>{currentGuideTarget.label}</strong>
            </div>
          </>
        ) : null}

        <div
          className={[
            'navigation-stage__player',
            isMoving ? 'is-walking' : '',
            `is-facing-${facing}`,
            completed ? 'is-complete' : '',
          ].join(' ')}
          style={playerStyle}
          data-testid="navigation-player"
          aria-label={`현재 위치: 가로 ${Math.round(position.x)}, 세로 ${Math.round(position.y)}`}
        >
          <span className="navigation-stage__player-halo" />
          <StudentVisual
            student={student}
            pose={isMoving ? 'walking' : 'standing'}
            outfit="workwear"
            decorative
            className="navigation-stage__player-visual"
          />
          {isMoving ? (
            <span className="navigation-stage__footsteps" aria-hidden="true">
              • • •
            </span>
          ) : null}
        </div>

        {supportLevel >= SUPPORT_ORDER.na && !completed ? (
          <div
            className={`navigation-stage__edge-arrow ${supportProfileId === 'da' ? 'is-large' : ''}`}
            data-navigation-control="true"
          >
            <span
              aria-hidden="true"
              style={{ transform: `rotate(${edgeArrowAngle}deg)` }}
            >
              ➜
            </span>
            <strong>{map.goal.label}</strong>
          </div>
        ) : null}

        <div
          className="navigation-stage__minimap"
          data-navigation-control="true"
          aria-label="미니맵"
        >
          <p>미니맵</p>
          <div>
            <span
              className="is-player"
              style={playerStyle}
              aria-label="현재 위치"
            />
            <span
              className="is-goal"
              style={goalStyle}
              aria-label={map.goal.label}
            />
          </div>
          <small>
            <span className="is-player-key" /> 현재 위치
            <span className="is-goal-key" /> {map.goal.label}
          </small>
        </div>

        <div
          className="navigation-stage__joystick"
          data-navigation-control="true"
          aria-label="가상 이동 조이스틱"
          onPointerDown={beginJoystick}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
              updateJoystick(event);
            }
          }}
          onPointerUp={endJoystick}
          onPointerCancel={endJoystick}
        >
          <span
            style={{
              transform: `translate(${joystickVisual.x}px, ${joystickVisual.y}px)`,
            }}
          />
          <i>이동</i>
        </div>

        {completed ? (
          <div className="navigation-stage__success" role="status">
            <span>✓</span>
            <strong>{map.goal.label} 도착!</strong>
          </div>
        ) : null}
      </div>

      <div className="navigation-stage__message" role="status">
        <span className={isMoving ? 'is-moving' : ''}>👟</span>
        {message}
      </div>
    </div>
  );
}
