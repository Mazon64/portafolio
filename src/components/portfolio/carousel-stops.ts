// Scroll positions where a horizontal track can rest: the start of each card, limited
// to how far the track goes. Cards that already fit together at the end share one stop.
export function carouselStops(offsets: number[], maxScroll: number) {
  if (maxScroll <= 2) return [0];
  const stops: number[] = [];
  for (const offset of offsets) {
    const stop = Math.round(Math.min(Math.max(offset, 0), maxScroll));
    if (!stops.length || stop - stops[stops.length - 1] > 2) stops.push(stop);
  }
  return stops;
}

export function nearestStop(stops: number[], position: number) {
  return stops.reduce((best, stop, index) => (Math.abs(stop - position) < Math.abs(stops[best] - position) ? index : best), 0);
}
