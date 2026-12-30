import gateStyles from './gate-list.module.css';

/** Two leaves between two posts. They swing open under the mouse, and while the gate is open beside the list. */
export function GateDrawing() {
  return (
    <svg aria-hidden="true" viewBox="0 0 236 52" className={gateStyles.drawing}>
      <path className={gateStyles.post} d="M14 52V8h14v44M208 52V8h14v44M10 8h22M204 8h22" />
      <path
        className={gateStyles.left}
        d="M30 52V24Q74 20 117 10V52M30 44H117M44 52V23M58 52V22M72 52V20M88 52V17M102 52V14"
      />
      <path
        className={gateStyles.right}
        d="M206 52V24Q162 20 119 10V52M206 44H119M192 52V23M178 52V22M164 52V20M148 52V17M134 52V14"
      />
    </svg>
  );
}
