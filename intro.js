/* First-load typewriter prologue.
   The sidebar keeps the title; the caption moves here, types itself out once,
   then dissolves into the map. Any click or key skips straight to the archive. */
(() => {
  "use strict";

  const intro = document.getElementById("intro");
  if (!intro) return;

  const inner = document.getElementById("intro-inner");
  const titleEl = document.getElementById("intro-title-text");
  const ledeEl = document.getElementById("intro-lede-text");
  const skip = document.getElementById("intro-skip");

  const TITLE = "一九九二 · 東涌谷檔案";
  const LEDE =
    "玫瑰園計劃動工之際，東涌新市鎮亦排上日程。政府委託香港中文大學人類學系，" +
    "於一九九二年前後在東涌谷展開民族誌調查。本檔案整理當年的田野筆記、村落訪談與相片，" +
    "按村落、詞語與地景重新編排。";

  intro.setAttribute("aria-label", TITLE + "。" + LEDE);

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let finished = false;
  let timer = 0;

  function clearTimer() {
    if (timer) { clearTimeout(timer); timer = 0; }
  }

  function finish() {
    if (finished) return;
    finished = true;
    clearTimer();
    document.body.classList.remove("intro-on");
    intro.classList.add("done");
    try { sessionStorage.setItem("t03-intro", "seen"); } catch (e) { /* private mode */ }
    window.setTimeout(() => { intro.hidden = true; }, 820);
  }

  function type(text, el, speed, onDone) {
    let i = 0;
    const step = () => {
      if (finished) return;
      // Two characters at a time keeps the rhythm readable in Chinese.
      i += 1;
      el.textContent = text.slice(0, i);
      if (i >= text.length) { onDone(); return; }
      const ch = text[i - 1];
      const pause = /[。！？；]/.test(ch) ? speed * 6 : /[，、]/.test(ch) ? speed * 3 : speed;
      timer = window.setTimeout(step, pause);
    };
    timer = window.setTimeout(step, speed);
  }

  function run() {
    if (reduced) {
      titleEl.textContent = TITLE;
      ledeEl.textContent = LEDE;
      inner.classList.add("typed");
      timer = window.setTimeout(finish, 2200);
      return;
    }
    type(TITLE, titleEl, 70, () => {
      const caret = titleEl.parentElement.querySelector(".caret");
      if (caret) caret.remove();
      inner.classList.add("typed");
      timer = window.setTimeout(() => {
        type(LEDE, ledeEl, 11, () => {
          timer = window.setTimeout(finish, 800);
        });
      }, 320);
    });
  }

  skip?.addEventListener("click", (event) => { event.stopPropagation(); finish(); });
  intro.addEventListener("click", finish);
  document.addEventListener("keydown", (event) => {
    if (finished) return;
    if (["Escape", "Enter", " ", "Spacebar"].includes(event.key)) {
      event.preventDefault();
      finish();
    }
  }, true);

  run();
})();
