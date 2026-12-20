/** MIORA işareti: tuvale serilmiş iki örtü ve onları tutan iki iğne. */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M10 4h18v9.500a1.500 1.500 0 0 1-1.500 1.500H10z" fill="var(--plum)" />
      <path d="M4 18.500A1.500 1.500 0 0 1 5.500 17H22v11H4z" fill="var(--lavender)" />
      <circle cx="6" cy="9.500" r="2" fill="var(--wine)" />
      <circle cx="26" cy="22.500" r="2" fill="var(--wine)" />
    </svg>
  )
}

export function Wordmark() {
  return (
    <span className="wordmark">
      <Mark />
      <span>MIORA</span>
    </span>
  )
}

/** Topundan açılan kumaş: komut alanındaki topun büyük hâli. */
export function ClothDrawing() {
  const fold = (t: number) => {
    const y = 34 + t * 132
    return `M52 ${y} C 130 ${y - 16}, 196 ${y + 26}, 268 ${y + 4} S 352 ${y - 6}, ${372 - 10 * Math.sin(t * Math.PI)} ${y + 8}`
  }
  const corners = [[372, 42], [372, 174]] as const
  return (
    <svg className="cloth" viewBox="0 0 400 216" aria-hidden="true">
      <path d={`${fold(0)} Q 352 108 372 174 C 352 164, 316 168, 268 170 S 130 150, 52 166 Z`} fill="var(--paper)" stroke="var(--line-strong)" />
      {[0.14, 0.28, 0.42, 0.56, 0.7, 0.84].map((t, i) => (
        <path key={t} d={fold(t)} pathLength={1} className="cloth-fold" style={{ animationDelay: `${i * 70}ms` }} />
      ))}
      <path d="M52 34v132" stroke="var(--plum)" strokeOpacity=".16" strokeWidth="14" />
      <rect x="22" y="12" width="32" height="176" rx="11" fill="var(--plum)" />
      <path d="M30 34v132" stroke="var(--paper)" strokeOpacity=".16" strokeWidth="3" strokeLinecap="round" />
      <circle cx="38" cy="25" r="5" fill="var(--lavender)" />
      <circle cx="38" cy="175" r="5" fill="var(--lavender)" />
      {corners.map(([x, y]) => (
        <g key={y}>
          <path d={`M${x - 13} ${y}h26M${x} ${y - 13}v26`} stroke="var(--lavender)" />
          <circle cx={x} cy={y} r="4" fill="var(--wine)" />
        </g>
      ))}
    </svg>
  )
}
