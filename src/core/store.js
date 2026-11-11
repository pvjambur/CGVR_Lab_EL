import { emit } from './bus.js';

const MAX_UNDO = 100;

let current = null;
let undoStack = [];
let redoStack = [];

export function getLayout() {
  return current;
}

export function setLayout(next, { record = true, reason = '' } = {}) {
  if (record && current !== null) {
    undoStack.push(structuredClone(current));
    if (undoStack.length > MAX_UNDO) undoStack.shift();
    redoStack = [];
  }
  current = structuredClone(next);
  emit('layout:changed', { reason });
}

export function update(fn, reason = '') {
  const next = structuredClone(current);
  fn(next);
  setLayout(next, { record: true, reason });
}

export function undo() {
  if (!undoStack.length) return;
  redoStack.push(structuredClone(current));
  current = undoStack.pop();
  emit('layout:changed', { reason: 'undo' });
}

export function redo() {
  if (!redoStack.length) return;
  undoStack.push(structuredClone(current));
  if (undoStack.length > MAX_UNDO) undoStack.shift();
  current = redoStack.pop();
  emit('layout:changed', { reason: 'redo' });
}

export function canUndo() { return undoStack.length > 0; }
export function canRedo() { return redoStack.length > 0; }
