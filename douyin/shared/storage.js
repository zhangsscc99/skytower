// 进度持久化：优先使用模板 cloud-progress.js（dy.loadArchive/saveArchive），
// 并同时落盘 localStorage 兜底，确保纯浏览器预览与单测环境下可靠持久化且无报错。

import { createCloudProgress } from '../cloud-progress.js';

const STORAGE_KEY = 'skytower_douyin_progress_v1';

export function sanitizeProgress(raw) {
  const bestFloor = Number.isSafeInteger(raw?.bestFloor) && raw.bestFloor >= 0 ? raw.bestFloor : 0;
  const bestScore = Number.isSafeInteger(raw?.bestScore) && raw.bestScore >= 0 ? raw.bestScore : 0;
  return { bestFloor, bestScore };
}

export function mergeProgress(a, b) {
  const left = sanitizeProgress(a);
  const right = sanitizeProgress(b);
  return {
    bestFloor: Math.max(left.bestFloor, right.bestFloor),
    bestScore: Math.max(left.bestScore, right.bestScore),
  };
}

export function createProgressStore(options = {}) {
  const storage = options.storage !== undefined ? options.storage : globalThis.localStorage || null;
  const enableCloud = options.enableCloud !== undefined ? options.enableCloud : true;
  const onChange = typeof options.onChange === 'function' ? options.onChange : () => {};

  let data = { bestFloor: 0, bestScore: 0 };

  function readLocal() {
    if (!storage || typeof storage.getItem !== 'function') return;
    try {
      const text = storage.getItem(STORAGE_KEY);
      if (!text) return;
      const parsed = JSON.parse(text);
      data = mergeProgress(data, parsed);
    } catch {
      // 损坏存档自动忽略
    }
  }

  function writeLocal() {
    if (!storage || typeof storage.setItem !== 'function') return;
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // 配额不足或隐私模式忽略
    }
  }

  // 检测是否处于具备云存档能力的抖音宿主
  const hasCloudApi =
    enableCloud &&
    typeof globalThis.dy !== 'undefined' &&
    typeof globalThis.dy.loadArchive === 'function' &&
    typeof globalThis.dy.saveArchive === 'function' &&
    typeof globalThis.dy.request === 'function';

  const cloud = hasCloudApi
    ? createCloudProgress(
        () => ({ bestFloor: data.bestFloor, bestScore: data.bestScore }),
        (record) => {
          const merged = mergeProgress(data, record);
          if (merged.bestFloor !== data.bestFloor || merged.bestScore !== data.bestScore) {
            data = merged;
            writeLocal();
            onChange({ ...data });
          }
        },
      )
    : null;

  readLocal();

  return {
    get bestFloor() {
      return data.bestFloor;
    },
    get bestScore() {
      return data.bestScore;
    },
    snapshot() {
      return { ...data };
    },
    start() {
      readLocal();
      if (cloud) void cloud.start();
    },
    record(floor, score) {
      const next = mergeProgress(data, {
        bestFloor: Math.max(0, Math.floor(Number(floor) || 0)),
        bestScore: Math.max(0, Math.floor(Number(score) || 0)),
      });
      if (next.bestFloor === data.bestFloor && next.bestScore === data.bestScore) {
        return false;
      }
      data = next;
      writeLocal();
      if (cloud) cloud.changed();
      onChange({ ...data });
      return true;
    },
  };
}
