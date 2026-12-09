'use strict';

function thumbIndexSpread(hand, width, height) {
  const distance = (a, b) => Math.hypot(
    (hand[a].x - hand[b].x) * width,
    (hand[a].y - hand[b].y) * height
  );
  const palm = distance(0, 9);
  return palm >= 4 ? distance(4, 8) / palm : Infinity;
}

function recoverMirroredHands(primary, mirrored) {
  const detected = primary.multiHandLandmarks ?? [];
  const handedness = primary.multiHandedness ?? [];
  const candidates = (mirrored.multiHandLandmarks ?? []).map((hand, index) => {
    const info = mirrored.multiHandedness?.[index];
    return {
      hand: hand.map(point => ({ ...point, x: 1 - point.x })),
      info: info ? { ...info, label: info.label === 'Left' ? 'Right' : 'Left' } : undefined
    };
  });
  const distance = (a, b) => Math.hypot(a[0].x - b[0].x, a[0].y - b[0].y);
  const sameHand = (a, b) => {
    const palm = Math.hypot(a[0].x - a[9].x, a[0].y - a[9].y);
    return distance(a, b) < Math.max(.055, palm * .7);
  };
  if (!detected.length && candidates.length === 2 &&
      !sameHand(candidates[0].hand, candidates[1].hand)) {
    return { ...primary, multiHandLandmarks: candidates.map(entry => entry.hand),
      multiHandedness: candidates.map(entry => entry.info) };
  }
  if (detected.length !== 1) return primary;
  const distinct = candidates.filter(entry => !sameHand(detected[0], entry.hand));
  const match = candidates.some(entry => sameHand(detected[0], entry.hand));
  const candidate = distinct.find(entry => match ||
    (entry.info?.label && handedness[0]?.label && entry.info.label !== handedness[0].label &&
      entry.info.score >= .65 && handedness[0].score >= .65));
  if (!candidate) return primary;
  return { ...primary, multiHandLandmarks: [detected[0], candidate.hand],
    multiHandedness: [handedness[0], candidate.info] };
}

class HandPair {
  constructor() {
    this.reset();
  }

  reset() {
    this.previous = null;
    this.lastSeenAt = -Infinity;
  }

  order(hands, handedness, now) {
    const entries = hands.map((hand, index) => ({
      hand, wrist: hand[0], label: handedness[index]?.label,
      confidence: handedness[index]?.score ?? 0
    }));
    if (entries.length !== 2) return entries;
    if (!this.previous || now - this.lastSeenAt > 420) {
      entries.sort((a, b) => a.wrist.x - b.wrist.x);
    } else {
      const cost = (entry, old) => Math.hypot(entry.wrist.x - old.wrist.x, entry.wrist.y - old.wrist.y) +
        (entry.confidence > .8 && old.confidence > .8 && entry.label !== old.label ? .16 : 0);
      if (cost(entries[1], this.previous[0]) + cost(entries[0], this.previous[1]) <
          cost(entries[0], this.previous[0]) + cost(entries[1], this.previous[1])) entries.reverse();
    }
    this.previous = entries;
    this.lastSeenAt = now;
    return entries;
  }
}

function orderFrameCorners(points, span) {
  const center = points.reduce((sum, point) => ({
    x: sum.x + point.x / 4,
    y: sum.y + point.y / 4
  }), { x: 0, y: 0 });
  const corners = points.slice().sort((a, b) =>
    Math.atan2(a.y - center.y, a.x - center.x) - Math.atan2(b.y - center.y, b.x - center.x)
  );
  // Reject crossed, collapsed or nearly collinear poses before they reach the renderer.
  const minimumTurn = (span * 0.018) ** 2;
  const usable = corners.every((a, index) => {
    const b = corners[(index + 1) % 4];
    const c = corners[(index + 2) % 4];
    return (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) > minimumTurn;
  });
  return usable ? corners : null;
}

function smoothFrameCorners(points, previous, elapsed, span) {
  let nearest = Infinity;
  let offset = 0;
  for (let shift = 0; shift < 4; shift++) {
    const error = points.reduce((total, point, index) => {
      const old = previous[(index + shift) % 4];
      return total + (point.x - old.x) ** 2 + (point.y - old.y) ** 2;
    }, 0);
    if (error < nearest) {
      nearest = error;
      offset = shift;
    }
  }
  return points.map((point, index) => {
    const old = previous.find(corner => point.id !== undefined && corner.id === point.id) ??
      previous[(index + offset) % 4];
    const movement = Math.hypot(point.x - old.x, point.y - old.y) / span;
    const timeConstant = 100 - Math.min(83, movement * 1650);
    const alpha = 1 - Math.exp(-elapsed / timeConstant);
    return { ...point, x: old.x + (point.x - old.x) * alpha, y: old.y + (point.y - old.y) * alpha };
  });
}

class FrameTracker {
  constructor() {
    this.reset();
  }

  reset() {
    this.points = null;
    this.count = 0;
    this.pendingCount = 0;
    this.pendingSince = 0;
    this.lastSeenAt = 0;
  }

  update(points, count, now, span) {
    if (!points) count = 0;
    if (count !== this.pendingCount) {
      this.pendingCount = count;
      this.pendingSince = now;
    }

    const confirmation = this.count === 2 && count === 1 ? 160 : 45;
    if (count && (count === this.count || now - this.pendingSince >= confirmation)) {
      const elapsed = Math.max(1, now - this.lastSeenAt);
      if (this.points && this.count === count && elapsed <= 320) {
        const smoothed = smoothFrameCorners(points, this.points, elapsed, span);
        points = orderFrameCorners(smoothed, span) ?? points;
      }
      const firstId = this.points?.[0]?.id;
      const firstIndex = firstId === undefined ? -1 : points.findIndex(point => point.id === firstId);
      this.points = firstIndex > 0 ? [...points.slice(firstIndex), ...points.slice(0, firstIndex)] : points;
      this.count = count;
      this.lastSeenAt = now;
      return { points: this.points, count, held: false };
    }

    if (this.points && now - this.lastSeenAt <= 290) {
      return { points: this.points, count: this.count, held: true };
    }

    this.points = null;
    this.count = 0;
    return { points: null, count: 0, held: false };
  }
}
