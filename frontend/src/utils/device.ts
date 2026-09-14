/**
 * Utility to detect mobile devices and determine the default landing route.
 * Mobile devices (phones, tablets, small screens) -> /worker-safety
 * Desktop devices -> /dashboard
 */
export function isMobileDevice(): boolean {
  if (typeof window === "undefined") return false;
  const uaMobile = /Mobi|Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent
  );
  const screenMobile = window.innerWidth <= 768;
  return uaMobile || screenMobile;
}

export function getDeviceDefaultRoute(): string {
  return isMobileDevice() ? "/worker-safety" : "/dashboard";
}
