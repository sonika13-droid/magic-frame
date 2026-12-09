'use strict';

function frameCenter(points) {
  return points.reduce((center, point) => ({
    x: center.x + point.x / points.length,
    y: center.y + point.y / points.length
  }), { x: 0, y: 0 });
}

function frameDiameter(points) {
  return Math.max(
    Math.hypot(points[0].x - points[2].x, points[0].y - points[2].y),
    Math.hypot(points[1].x - points[3].x, points[1].y - points[3].y)
  );
}

function framesOverlap(first, second) {
  // A separating edge normal exists when two convex frames do not overlap.
  for (const polygon of [first, second]) {
    for (let index = 0; index < polygon.length; index++) {
      const a = polygon[index];
      const b = polygon[(index + 1) % polygon.length];
      const project = point => (point.x - a.x) * (b.y - a.y) - (point.y - a.y) * (b.x - a.x);
      const left = first.map(project);
      const right = second.map(project);
      if (Math.max(...left) <= Math.min(...right) || Math.max(...right) <= Math.min(...left)) return false;
    }
  }
  return true;
}

class TossedPortal {
  reset() {
    this.motion = null;
    this.flight = null;
    this.catchReady = false;
  }

  update(points, now, width, height) {
    const span = Math.min(width, height);
    if (this.flight) {
      if (!points) this.catchReady = true;
      const flight = this.flight;
      const age = now - flight.time;
      const distance = 520 * (1 - Math.exp(-age / 520));
      const drift = (position, velocity, limit) => {
        const cycle = ((position + velocity * distance) % (2 * limit) + 2 * limit) % (2 * limit);
        return Math.min(cycle, 2 * limit - cycle) - position;
      };
      const x = drift(flight.center.x, flight.vx, width);
      const y = drift(flight.center.y, flight.vy, height);
      const airborne = flight.points.map(point => ({ x: point.x + x, y: point.y + y }));
      const hand = points && frameCenter(points);
      if (age > 2100 || (age > 190 && this.catchReady && hand &&
          Math.hypot(hand.x - flight.center.x - x, hand.y - flight.center.y - y) < span * 0.22)) {
        this.reset();
      } else {
        return airborne;
      }
    }

    if (!points) {
      this.motion = null;
      return null;
    }
    const center = frameCenter(points);
    const previous = this.motion;
    if (!previous) {
      this.motion = { center, time: now, vx: 0, vy: 0 };
      return null;
    }
    const elapsed = now - previous.time;
    if (elapsed < 12) return null;
    const vx = (center.x - previous.center.x) / elapsed;
    const vy = (center.y - previous.center.y) / elapsed;
    this.motion = { center, time: now, vx, vy };
    const speed = Math.hypot(vx, vy);
    const sameDirection = vx * previous.vx + vy * previous.vy > 0;
    if (elapsed <= 140 && speed > span * 0.0011 &&
        sameDirection && Math.hypot(previous.vx, previous.vy) > span * 0.00055) {
      const strength = Math.min(1, span * 0.0024 / speed);
      this.flight = { points, center, vx: vx * strength, vy: vy * strength, time: now };
      this.catchReady = false;
      return points;
    }
    return null;
  }
}

class CameraHistory {
  constructor() {
    this.clear();
  }

  clear() {
    this.samples = [];
    this.next = 0;
    this.lastAt = -Infinity;
  }

  capture(image, metrics, mirrored, width, height, now) {
    if (now - this.lastAt < 62) return;
    const scale = Math.min(1, 360 / Math.max(width, height));
    const slot = this.samples[this.next] ?? { canvas: document.createElement('canvas') };
    const target = slot.canvas;
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    if (target.width !== w) target.width = w;
    if (target.height !== h) target.height = h;
    const context = target.getContext('2d');
    context.setTransform(mirrored ? -w / width : w / width, 0, 0, h / height, mirrored ? w : 0, 0);
    context.drawImage(image, metrics.offsetX, metrics.offsetY, metrics.drawW, metrics.drawH);
    slot.time = now;
    this.samples[this.next] = slot;
    this.next = (this.next + 1) % 72;
    this.lastAt = now;
  }

  at(time) {
    let oldest = this.samples[0];
    let nearest;
    for (const sample of this.samples) {
      if (sample.time < oldest.time) oldest = sample;
      if (sample.time <= time && (!nearest || sample.time > nearest.time)) nearest = sample;
    }
    return (nearest ?? oldest)?.canvas;
  }
}

class BeatShutter {
  constructor(audio) {
    this.audio = audio;
    this.lastBeat = -Infinity;
    this.reset();
  }

  reset() {
    this.average = 0;
    this.previous = 0;
    this.lastBeat = -Infinity;
    this.wasPlaying = false;
  }

  async prepare() {
    if (!this.context) {
      const AudioEngine = window.AudioContext || window.webkitAudioContext;
      if (!AudioEngine) throw new Error('Web Audio is unavailable');
      this.context = new AudioEngine();
      this.analyser = this.context.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.45;
      this.bins = new Uint8Array(this.analyser.frequencyBinCount);
      this.source = this.context.createMediaElementSource(this.audio);
      this.recordingOutput = this.context.createMediaStreamDestination();
      this.source.connect(this.analyser);
      this.analyser.connect(this.context.destination);
      this.analyser.connect(this.recordingOutput);
    }
    await this.context.resume();
  }

  tick(now) {
    if (!this.analyser || this.audio.paused || this.audio.ended) {
      if (this.wasPlaying) this.reset();
      return false;
    }
    this.analyser.getByteFrequencyData(this.bins);
    const hzPerBin = this.context.sampleRate / this.analyser.fftSize;
    const start = Math.max(1, Math.ceil(45 / hzPerBin));
    const end = Math.floor(180 / hzPerBin);
    let level = 0;
    for (let index = start; index <= end; index++) level += this.bins[index];
    level /= end - start + 1;
    if (!this.wasPlaying) {
      this.wasPlaying = true;
      this.average = this.previous = level;
      return false;
    }
    const onset = level > 75 && level > this.average * 1.12 + 5 &&
      level - this.previous > 5 && now - this.lastBeat >= 280;
    this.average += (level - this.average) * 0.09;
    this.previous = level;
    if (onset) this.lastBeat = now;
    return onset;
  }
}

class GestureReplay {
  constructor() {
    this.clear();
  }

  clear() {
    this.frames = [];
    this.next = 0;
    this.lastAt = -Infinity;
    this.sawFrame = false;
    this.releasedAt = null;
  }

  capture(source, now) {
    if (now - this.lastAt < 62) return;
    const scale = Math.min(1, 480 / Math.max(source.width, source.height));
    const image = this.frames[this.next]?.image ?? document.createElement('canvas');
    const width = Math.max(1, Math.round(source.width * scale));
    const height = Math.max(1, Math.round(source.height * scale));
    if (image.width !== width) image.width = width;
    if (image.height !== height) image.height = height;
    image.getContext('2d').drawImage(source, 0, 0, width, height);
    this.frames[this.next] = { image, time: now };
    this.next = (this.next + 1) % 100;
    this.lastAt = now;
  }

  update(source, active, hands, now) {
    this.capture(source, now);
    if (active) {
      this.sawFrame = true;
      this.releasedAt = null;
    } else if (this.sawFrame && hands < 2) {
      this.releasedAt ??= now;
    } else {
      this.releasedAt = null;
    }
    if (this.releasedAt === null || now - this.releasedAt < 250) return null;
    const clip = this.frames.filter(frame => frame.time >= now - 5000).sort((a, b) => a.time - b.time);
    this.clear();
    return clip;
  }
}
