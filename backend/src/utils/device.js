import { sha256 } from "./tokens.js";

export function describeDevice(ua = "") {
  if (!ua) return "Unknown device";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /Chrome\//.test(ua)
        ? "Chrome"
        : /Firefox\//.test(ua)
          ? "Firefox"
          : /Safari\//.test(ua)
            ? "Safari"
            : /^curl|^node|^undici/i.test(ua)
              ? ua.split(/[\s/]/)[0]
              : "Browser";
  const os = /Windows/.test(ua)
    ? "Windows"
    : /Android/.test(ua)
      ? "Android"
      : /iPhone|iPad/.test(ua)
        ? "iOS"
        : /Mac OS X/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : "Unknown OS";
  return `${browser} · ${os}`;
}

/** Stable identity of "this browser on this network" for new-login detection. */
export const fingerprint = (ua, ip) => sha256(`${describeDevice(ua)}|${ip || ""}`);
