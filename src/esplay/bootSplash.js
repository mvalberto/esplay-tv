// The boot intro the package puts in index.html stays until the first screen is ready.
export const hideBootSplash = () => {
  if (typeof window !== 'undefined' && window.esplayHideBootSplash) window.esplayHideBootSplash()
}
