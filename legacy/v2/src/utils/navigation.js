const EPSILON = 0.0001;

export function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

export function normalizeVector(x = 0, y = 0) {
  const length = Math.hypot(x, y);
  if (length < EPSILON) {
    return { x: 0, y: 0, length: 0 };
  }
  return {
    x: x / length,
    y: y / length,
    length,
  };
}

export function getJoystickVector(pointer, bounds, maximumRatio = 0.34) {
  const maximum = Math.max(1, bounds.width * maximumRatio);
  const rawX = pointer.clientX - (bounds.left + bounds.width / 2);
  const rawY = pointer.clientY - (bounds.top + bounds.height / 2);
  const length = Math.hypot(rawX, rawY);
  const scale = length > maximum ? maximum / length : 1;
  const visual = {
    x: rawX * scale,
    y: rawY * scale,
  };

  return {
    input: {
      x: visual.x / maximum,
      y: visual.y / maximum,
    },
    visual,
  };
}

export function distanceBetween(first, second) {
  return Math.hypot(
    Number(first?.x ?? 0) - Number(second?.x ?? 0),
    Number(first?.y ?? 0) - Number(second?.y ?? 0),
  );
}

export function isPointInsideZone(position, zone) {
  return (
    position.x >= zone.x &&
    position.x <= zone.x + zone.width &&
    position.y >= zone.y &&
    position.y <= zone.y + zone.height
  );
}

export function circleIntersectsRectangle(position, radius, rectangle) {
  const nearestX = clamp(
    position.x,
    rectangle.x,
    rectangle.x + rectangle.width,
  );
  const nearestY = clamp(
    position.y,
    rectangle.y,
    rectangle.y + rectangle.height,
  );
  const deltaX = position.x - nearestX;
  const deltaY = position.y - nearestY;
  return deltaX * deltaX + deltaY * deltaY < radius * radius;
}

export function isPositionBlocked(map, position, radius) {
  const bounds = map.bounds ?? {
    x: 0,
    y: 0,
    width: map.world.width,
    height: map.world.height,
  };

  if (
    position.x - radius < bounds.x ||
    position.x + radius > bounds.x + bounds.width ||
    position.y - radius < bounds.y ||
    position.y + radius > bounds.y + bounds.height
  ) {
    return true;
  }

  return (map.obstacles ?? []).some((obstacle) =>
    circleIntersectsRectangle(position, radius, obstacle),
  );
}

export function moveWithCollisions({
  map,
  position,
  input,
  speed,
  deltaSeconds,
  radius,
}) {
  const direction = normalizeVector(input.x, input.y);
  if (direction.length === 0 || deltaSeconds <= 0) {
    return { position, moved: false, collided: false };
  }

  const distance = speed * deltaSeconds;
  const deltaX = direction.x * distance;
  const deltaY = direction.y * distance;
  let nextPosition = { ...position };
  let collided = false;

  const xPosition = {
    x: nextPosition.x + deltaX,
    y: nextPosition.y,
  };
  if (!isPositionBlocked(map, xPosition, radius)) {
    nextPosition = xPosition;
  } else {
    collided = true;
  }

  const yPosition = {
    x: nextPosition.x,
    y: nextPosition.y + deltaY,
  };
  if (!isPositionBlocked(map, yPosition, radius)) {
    nextPosition = yPosition;
  } else {
    collided = true;
  }

  return {
    position: nextPosition,
    moved:
      Math.abs(nextPosition.x - position.x) > EPSILON ||
      Math.abs(nextPosition.y - position.y) > EPSILON,
    collided,
  };
}

export function getFacingDirection(input, previous = 'right') {
  if (Math.abs(input.x) > Math.abs(input.y)) {
    return input.x < 0 ? 'left' : 'right';
  }
  if (Math.abs(input.y) > EPSILON) {
    return input.y < 0 ? 'up' : 'down';
  }
  return previous;
}

export function getActiveDetourZone(map, position) {
  return (
    (map.detourZones ?? []).find((zone) =>
      isPointInsideZone(position, zone),
    ) ?? null
  );
}

export function getGoalDistance(map, position) {
  return distanceBetween(position, map.goal);
}

export function getCheckpointIndex(map, position, currentIndex) {
  const checkpoints = map.guideCheckpoints ?? [];
  let nextIndex = Math.min(currentIndex, Math.max(0, checkpoints.length - 1));

  while (nextIndex < checkpoints.length - 1) {
    const checkpoint = checkpoints[nextIndex];
    if (
      distanceBetween(position, checkpoint) >
      Number(checkpoint.reachedRadius ?? 72)
    ) {
      break;
    }
    nextIndex += 1;
  }

  return nextIndex;
}

export function worldPositionToPercent(map, position) {
  return {
    left: `${(position.x / map.world.width) * 100}%`,
    top: `${(position.y / map.world.height) * 100}%`,
  };
}
