// A light haptic tick (see the README, "Section rail"). Android browsers have the Vibration API. iPhones do not, but Safari (iOS 18 and
// later) gives a tick when a switch-style checkbox is toggled through its label, so a hidden one is toggled instead. Elsewhere it
// does nothing.
let label = null;
function iosSwitch() {
  if (label) return label;
  label = document.createElement('label');
  label.setAttribute('aria-hidden', 'true');
  label.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('switch', '');
  input.tabIndex = -1;
  label.appendChild(input);
  document.body.appendChild(label);
  return label;
}

export function haptic() {
  try {
    if (typeof navigator.vibrate === 'function' && navigator.vibrate(6)) return;
    if (/iPhone|iPad|iPod/.test(navigator.userAgent)) iosSwitch().click();
  } catch {
    /* no haptics here */
  }
}
