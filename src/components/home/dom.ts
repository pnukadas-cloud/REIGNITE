export function focusPinInput() {
  document
    .getElementById("join-console")
    ?.scrollIntoView({ behavior: "smooth", block: "center" });
  setTimeout(() => document.getElementById("pin-input")?.focus(), 220);
}

export function scrollToLineup() {
  document
    .getElementById("scheduled-lineup")
    ?.scrollIntoView({ behavior: "smooth", block: "center" });
}
