export function browserLabelFromAgent(value: string) {
  const raw = value.replace(/[\u0000-\u001f]/g, "").trim();
  if (!raw) return "Unknown browser";
  if (!/mozilla|applewebkit|gecko\//i.test(raw) && raw.length <= 80) return raw;
  const browser = browserName(raw);
  const system = operatingSystem(raw);
  if (browser && system) return `${browser} on ${system}`;
  if (browser) return browser;
  if (system) return system;
  return "Unknown browser";
}

function browserName(agent: string) {
  if (/Cursor\//i.test(agent)) return "Cursor";
  if (/Edg\//i.test(agent)) return "Edge";
  if (/OPR\/|Opera/i.test(agent)) return "Opera";
  if (/Firefox\/|FxiOS\//i.test(agent)) return "Firefox";
  if (/Chrome\/|CriOS\//i.test(agent)) return "Chrome";
  if (/Electron\//i.test(agent)) return "Electron";
  if (/Safari\//i.test(agent)) return "Safari";
  return "";
}

function operatingSystem(agent: string) {
  if (/Windows NT/i.test(agent)) return "Windows";
  if (/Android/i.test(agent)) return "Android";
  if (/iPhone|iPad|iOS/i.test(agent)) return "iOS";
  if (/Mac OS X|Macintosh/i.test(agent)) return "macOS";
  if (/CrOS/i.test(agent)) return "ChromeOS";
  if (/Linux/i.test(agent)) return "Linux";
  return "";
}
