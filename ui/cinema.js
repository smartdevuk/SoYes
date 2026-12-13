export const nativeScreen = typeof window.soyesMovieFullscreen === 'function'
export function setScreen(mode) {
  if (mode === 'query') return Promise.resolve(false)
  return window.soyesMovieFullscreen(location.hash.slice(1), mode === 'enter')
}
