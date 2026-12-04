(() => {
  const STORAGE_KEY = 'jon_ranum_flipbook_v5';

  const spreadBook = document.getElementById('spreadBook');
  const coverSheet = document.getElementById('coverSheet');
  const turningSheet = document.getElementById('turningSheet');

  const prevBtn = document.getElementById('prevBtn');
  const nextBtn = document.getElementById('nextBtn');
  const dotBtns = Array.from(document.querySelectorAll('.dot-btn'));
  const orientationPill = document.getElementById('orientationPill');
  const orientationText = document.getElementById('orientationText');
  const gestureHint = document.getElementById('gestureHint');
  const backToCoverBtn = document.getElementById('backToCoverBtn');
  const reopenBtn = document.getElementById('reopenBtn');

  const soundBtn = document.getElementById('soundBtn');
  const soundIcon = document.getElementById('soundIcon');
  const editBtn = document.getElementById('editBtn');
  const editorDrawer = document.getElementById('editorDrawer');
  const closeDrawer = document.getElementById('closeDrawer');
  const rawImageToggle = document.getElementById('rawImageToggle');
  const resetTextBtn = document.getElementById('resetTextBtn');

  // State: 1 = Cover, 2 = Halaman 2 & 3, 3 = Halaman 4 & 5
  let currentPart = 1;
  let coverRotated = false;
  let soundEnabled = true;
  let audioCtx = null;

  function playPaperFlipSound() {
    if (!soundEnabled) return;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      if (!audioCtx) audioCtx = new AudioContextClass();
      if (audioCtx.state === 'suspended') audioCtx.resume();

      const duration = 0.28;
      const sampleRate = audioCtx.sampleRate;
      const bufferSize = Math.floor(sampleRate * duration);
      const buffer = audioCtx.createBuffer(1, bufferSize, sampleRate);
      const data = buffer.getChannelData(0);

      for (let i = 0; i < bufferSize; i++) {
        const t = i / bufferSize;
        const env = Math.sin(Math.PI * Math.pow(t, 0.65)) * (1 - t * 0.45);
        data[i] = (Math.random() * 2 - 1) * env;
      }

      const source = audioCtx.createBufferSource();
      source.buffer = buffer;

      const bandpass = audioCtx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.setValueAtTime(1100, audioCtx.currentTime);
      bandpass.frequency.exponentialRampToValueAtTime(2200, audioCtx.currentTime + duration * 0.6);
      bandpass.Q.value = 0.85;

      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0.16, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + duration);

      source.connect(bandpass);
      bandpass.connect(gain);
      gain.connect(audioCtx.destination);
      source.start();
    } catch {
      // Ignore audio errors
    }
  }

  function updateUI() {
    prevBtn.disabled = currentPart === 1 && !coverRotated;
    nextBtn.disabled = currentPart === 3;

    dotBtns.forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.part) === currentPart);
    });

    if (currentPart === 1) {
      if (!coverRotated) {
        orientationPill.classList.remove('is-open');
        orientationText.textContent = 'Bagian 1 • Sampul Vertikal';
        gestureHint.textContent = 'Klik sampul untuk memutar terlebih dahulu';
      } else {
        orientationPill.classList.add('is-open');
        orientationText.textContent = 'Bagian 1 • Siap Dibuka';
        gestureHint.textContent = 'Seret sampul ke atas atau klik untuk membuka undangan';
      }
    } else if (currentPart === 2) {
      orientationPill.classList.add('is-open');
      orientationText.textContent = 'Bagian 2 • Halaman 2 & 3';
      gestureHint.textContent = 'Seret halaman 3 ke atas atau klik untuk membalik ke halaman 4 & 5';
    } else {
      orientationPill.classList.add('is-open');
      orientationText.textContent = 'Bagian 3 • Halaman 4 & 5';
      gestureHint.textContent = 'Seret halaman 4 ke bawah atau klik untuk kembali ke halaman 2 & 3';
    }
  }

  function applyState(animated = true) {
    spreadBook.classList.toggle('is-open', currentPart >= 2);

    coverSheet.classList.toggle('is-rotated', coverRotated);
    coverSheet.classList.toggle('is-animating', animated);
    turningSheet.classList.toggle('is-animating', animated);

    if (currentPart === 1) {
      coverSheet.style.transform = 'rotateX(0deg)';
      coverSheet.style.opacity = '1';
      coverSheet.style.pointerEvents = 'auto';
      turningSheet.style.transform = 'rotateX(0deg)';
    } else {
      coverSheet.style.transform = 'rotateX(135deg)';
      coverSheet.style.opacity = '0';
      coverSheet.style.pointerEvents = 'none';
      const innerAngle = currentPart === 3 ? 180 : 0;
      turningSheet.style.transform = `rotateX(${innerAngle}deg)`;
    }

    coverSheet.style.setProperty('--sheen', '0');
    turningSheet.style.setProperty('--sheen', '0');
    updateUI();
  }

  function rotateCoverFirst() {
    if (currentPart !== 1 || coverRotated) return;
    coverRotated = true;
    playPaperFlipSound();
    applyState(true);
  }

  function goToPart(targetPart) {
    const clamped = Math.max(1, Math.min(3, targetPart));
    if (clamped === 1) {
      if (currentPart !== 1) playPaperFlipSound();
      currentPart = 1;
      coverRotated = false;
      applyState(true);
      return;
    }
    if (clamped >= 2) {
      coverRotated = true;
    }
    if (clamped !== currentPart) {
      playPaperFlipSound();
      currentPart = clamped;
    }
    applyState(true);
  }

  // --- Bagian 1: Cover Sheet Rotate First -> Drag-to-Flip Upward (rotateX 0 -> 135deg) ---
  let coverDrag = null;

  coverSheet.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (currentPart !== 1) return;

    if (!coverRotated) {
      coverDrag = { rotateOnly: true, moved: false, startY: e.clientY };
      return;
    }

    const rect = coverSheet.getBoundingClientRect();
    coverDrag = {
      rotateOnly: false,
      startY: e.clientY,
      startTime: performance.now(),
      height: Math.max(rect.height, 200),
      progress: 0,
      moved: false
    };

    coverSheet.classList.remove('is-animating');
    coverSheet.setPointerCapture(e.pointerId);
  });

  coverSheet.addEventListener('pointermove', (e) => {
    if (!coverDrag || coverDrag.rotateOnly) return;
    const dy = e.clientY - coverDrag.startY;
    if (Math.abs(dy) > 5) coverDrag.moved = true;
    if (!coverDrag.moved) return;

    const p = Math.max(0, Math.min(1, -dy / (coverDrag.height * 0.72)));
    coverDrag.progress = p;

    coverSheet.style.transform = `rotateX(${135 * p}deg)`;
    coverSheet.style.opacity = (p < 0.65 ? 1 : Math.max(0, 1 - (p - 0.65) / 0.35)).toFixed(3);
    coverSheet.style.setProperty('--sheen', (Math.sin(p * Math.PI) * 0.85).toFixed(3));
    spreadBook.classList.toggle('is-open', p > 0.25);
  });

  function finishCoverDrag(e) {
    if (!coverDrag) return;
    const state = coverDrag;
    coverDrag = null;

    if (state.rotateOnly) {
      rotateCoverFirst();
      return;
    }

    if (!state.moved) {
      goToPart(2);
      return;
    }

    const elapsed = Math.max(1, performance.now() - state.startTime);
    const dy = e.clientY - state.startY;
    const velocity = Math.abs(dy) / elapsed;

    if (state.progress > 0.25 || (velocity > 0.4 && dy < -18)) {
      goToPart(2);
    } else {
      applyState(true);
    }
  }

  coverSheet.addEventListener('pointerup', finishCoverDrag);
  coverSheet.addEventListener('pointercancel', finishCoverDrag);

  // --- Bagian 2 <-> 3: Turning Sheet Drag-to-Flip (rotateX 0 <-> 180deg) ---
  let dragState = null;

  turningSheet.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (currentPart === 1) return;

    const rect = turningSheet.getBoundingClientRect();
    dragState = {
      fromPart: currentPart,
      startY: e.clientY,
      startTime: performance.now(),
      pageHeight: Math.max(rect.height, 140),
      progress: currentPart === 3 ? 1 : 0,
      moved: false,
      hitAction: e.target.closest('.edge-hit')?.dataset.action || null
    };

    turningSheet.classList.remove('is-animating');
    turningSheet.setPointerCapture(e.pointerId);
  });

  turningSheet.addEventListener('pointermove', (e) => {
    if (!dragState) return;
    const dy = e.clientY - dragState.startY;
    if (Math.abs(dy) > 5) dragState.moved = true;
    if (!dragState.moved) return;

    let p;
    if (dragState.fromPart === 2) {
      p = Math.max(0, Math.min(1, -dy / (dragState.pageHeight * 1.05)));
    } else {
      p = Math.max(0, Math.min(1, 1 - dy / (dragState.pageHeight * 1.05)));
    }
    dragState.progress = p;

    turningSheet.style.transform = `rotateX(${180 * p}deg)`;
    turningSheet.style.setProperty('--sheen', (Math.sin(p * Math.PI) * 0.9).toFixed(3));
  });

  function finishDrag(e) {
    if (!dragState) return;
    const state = dragState;
    dragState = null;

    if (!state.moved) {
      if (state.hitAction === 'toPart3' || state.fromPart === 2) {
        goToPart(3);
      } else if (state.hitAction === 'toPart2' || state.fromPart === 3) {
        goToPart(2);
      }
      return;
    }

    const elapsed = Math.max(1, performance.now() - state.startTime);
    const dy = e.clientY - state.startY;
    const velocity = Math.abs(dy) / elapsed;

    if (state.fromPart === 2) {
      if (state.progress > 0.28 || (velocity > 0.42 && dy < -18)) {
        goToPart(3);
      } else {
        applyState(true);
      }
    } else {
      if (state.progress < 0.72 || (velocity > 0.42 && dy > 18)) {
        goToPart(2);
      } else {
        applyState(true);
      }
    }
  }

  turningSheet.addEventListener('pointerup', finishDrag);
  turningSheet.addEventListener('pointercancel', finishDrag);

  // --- Navigation Controls ---
  nextBtn.addEventListener('click', () => {
    if (currentPart === 1 && !coverRotated) {
      rotateCoverFirst();
    } else {
      goToPart(currentPart + 1);
    }
  });
  prevBtn.addEventListener('click', () => {
    if (currentPart === 1 && coverRotated) {
      coverRotated = false;
      playPaperFlipSound();
      applyState(true);
    } else {
      goToPart(currentPart - 1);
    }
  });
  backToCoverBtn.addEventListener('click', () => goToPart(1));
  reopenBtn.addEventListener('click', () => goToPart(1));

  dotBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      goToPart(Number(btn.dataset.part));
    });
  });

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'PageDown') {
      nextBtn.click();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'PageUp') {
      prevBtn.click();
    }
  });

  // --- Sound Toggle ---
  soundBtn.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    soundBtn.setAttribute('aria-pressed', String(soundEnabled));
    soundIcon.textContent = soundEnabled ? '🔊' : '🔇';
  });

  // --- Text Customizer Drawer ---
  const defaultFields = {};
  document.querySelectorAll('[data-field]').forEach((el) => {
    defaultFields[el.dataset.field] = el.textContent.trim();
  });

  function loadSavedSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data.rawImages) {
        document.body.classList.add('raw-images');
        rawImageToggle.checked = true;
      }
      if (data.fields) {
        Object.entries(data.fields).forEach(([key, val]) => {
          const el = document.querySelector(`[data-field="${key}"]`);
          if (el && typeof val === 'string') el.textContent = val;
        });
      }
    } catch {
      // ignore
    }
  }

  function saveSettings() {
    const fields = {};
    document.querySelectorAll('[data-field]').forEach((el) => {
      fields[el.dataset.field] = el.textContent;
    });
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          rawImages: document.body.classList.contains('raw-images'),
          fields
        })
      );
    } catch {
      // ignore
    }
  }

  function syncDrawerInputs() {
    document.querySelectorAll('[data-target]').forEach((input) => {
      const target = document.querySelector(`[data-field="${input.dataset.target}"]`);
      if (target) input.value = target.textContent.trim();
    });
  }

  editBtn.addEventListener('click', () => {
    const willOpen = !editorDrawer.classList.contains('open');
    editorDrawer.classList.toggle('open', willOpen);
    editorDrawer.setAttribute('aria-hidden', String(!willOpen));
    editBtn.setAttribute('aria-expanded', String(willOpen));
    if (willOpen) syncDrawerInputs();
  });

  closeDrawer.addEventListener('click', () => {
    editorDrawer.classList.remove('open');
    editorDrawer.setAttribute('aria-hidden', 'true');
    editBtn.setAttribute('aria-expanded', 'false');
  });

  rawImageToggle.addEventListener('change', () => {
    document.body.classList.toggle('raw-images', rawImageToggle.checked);
    saveSettings();
  });

  document.querySelectorAll('[data-target]').forEach((input) => {
    input.addEventListener('input', () => {
      const target = document.querySelector(`[data-field="${input.dataset.target}"]`);
      if (target) {
        target.textContent = input.value;
        saveSettings();
      }
    });
  });

  resetTextBtn.addEventListener('click', () => {
    Object.entries(defaultFields).forEach(([key, val]) => {
      const el = document.querySelector(`[data-field="${key}"]`);
      if (el) el.textContent = val;
    });
    document.body.classList.remove('raw-images');
    rawImageToggle.checked = false;
    syncDrawerInputs();
    localStorage.removeItem(STORAGE_KEY);
  });

  // Init
  loadSavedSettings();
  applyState(false);
})();
