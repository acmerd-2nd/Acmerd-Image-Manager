import { useSyncExternalStore } from 'react'

/**
 * 年度总结页「俺有个法儿」动画控制状态（页面级单例）。
 * - 控制玻璃年份自转、滚动标题切换、作品球体自动慢转。
 * - 组件卸载（离开 /annual）时通过 resetMotionControl 恢复默认，避免影响其它页面。
 */

export interface MotionControlState {
  paused: boolean
  /** 倍速：1 / 2 / 3 循环 */
  speed: number
  /** 「俺有个法儿」徽章本身是否隐藏 */
  hidden: boolean
}

const INITIAL_STATE: MotionControlState = { paused: false, speed: 1, hidden: false }

let state: MotionControlState = { ...INITIAL_STATE }
const listeners = new Set<() => void>()

function emit() {
  for (const l of listeners) l()
}

function setState(patch: Partial<MotionControlState>) {
  state = { ...state, ...patch }
  emit()
}

export function getMotionControl(): MotionControlState {
  return state
}

export function subscribeMotionControl(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useMotionControl(): MotionControlState {
  return useSyncExternalStore(subscribeMotionControl, getMotionControl, getMotionControl)
}

export function toggleMotionPause() {
  setState({ paused: !state.paused })
}

export function cycleMotionSpeed() {
  const next = state.speed >= 3 ? 1 : state.speed + 1
  setState({ speed: next, paused: false })
}

export function toggleBadgeHidden() {
  setState({ hidden: !state.hidden })
}

export function resetMotionControl() {
  setState({ ...INITIAL_STATE })
}
