// A light haptic tick (see the README, "Section rail"). Android browsers have the Vibration API. iPhones do not; Safari (iOS 18 and
// later) gives the system tick when a switch-style checkbox is toggled through its label, so one is made, clicked and removed (the
// construction known to work: a hidden label holding <input type="checkbox" switch> in the document head). Safari only ticks inside a
// real tap (a finger lifted), so on an iPhone the tap on an icon and the release of a drag tick; the ticks while sliding may not.
export function haptic() {
  try {
    if (typeof navigator.vibrate === 'function' && navigator.vibrate(8)) return;
    const label = document.createElement('label');
    label.setAttribute('aria-hidden', 'true');
    label.style.display = 'none';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    label.appendChild(input);
    document.head.appendChild(label);
    label.click();
    document.head.removeChild(label);
  } catch {
    /* no haptics here */
  }
}
