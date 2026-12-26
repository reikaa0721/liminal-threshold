const paths:Record<string,string>={
  moon:'<path d="M20.9 14A9.1 9.1 0 1 1 10 3a7.4 7.4 0 0 0 10.9 11Z"/><path d="M17 3v5m-2.5-2.5h5"/>',
  expand:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  shrink:'<path d="M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5"/>',
  list:'<path d="M3 5h15M3 11h9M3 17h6M17 17V9l4-1"/><ellipse cx="14" cy="18" rx="3" ry="2.5"/>',
  music:'<path d="M9 17V6l11-2v11M9 9l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2.6"/><ellipse cx="17" cy="16" rx="3" ry="2.6"/>',
  mix:'<path d="M3 7h3m4 0h11M3 17h11m4 0h3"/><circle cx="8" cy="7" r="2.3"/><circle cx="16" cy="17" r="2.3"/>',
  close:'<path d="M6 6l12 12M6 18 18 6"/>',
  play:'<path d="M6 4Q6 2 8 3L21 11Q22 12 21 13L8 21Q6 22 6 20Z" stroke="none" fill="currentColor"/>',
  pause:'<path d="M7.8 5v14M16.2 5v14" stroke-width="4.8" stroke-linecap="butt"/>',
  next:'<path d="M5 5v14l11-7Z" fill="currentColor" stroke-width="2.4"/><path d="M18 5v14" stroke-width="3"/>',
  repeat:'<path d="M17 2l3.5 3.5L17 9M3 11V9a3.5 3.5 0 0 1 3.5-3.5H20M7 22l-3.5-3.5L7 15M21 13v2a3.5 3.5 0 0 1-3.5 3.5H4"/>',
  heart:'<path d="M12 21C7 17 2 13 2 8a5.4 5.4 0 0 1 10-2.5A5.4 5.4 0 0 1 22 8c0 5-5 9-10 13Z"/>',
  sound:'<path d="M3 9h4l5-5v16l-5-5H3ZM16 9a5 5 0 0 1 0 6M19 6a9 9 0 0 1 0 12"/>',
  muted:'<path d="M3 9h4l5-5v16l-5-5H3ZM16 10l5 5m0-5-5 5"/>',
  record:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5" fill="currentColor"/>',
  bin:'<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
  check:'<path d="M4 12l5 5L20 6"/>'
}
paths.prev='<g transform="rotate(180,12,12)">'+paths.next+'</g>'
paths.one=paths.repeat+'<path d="M11 11l1.5-1.5v5"/>'
export const icon=(name:string)=>'<svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+paths[name]+'</svg>'
