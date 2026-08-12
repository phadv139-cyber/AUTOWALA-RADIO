// ============================================================================
// WVLF Night Signal Radio — player logic
// ============================================================================

// ---- Playlist data ---------------------------------------------------------
// Each entry maps to a local file in songs/. Swap these paths and metadata
// for your own tracks — the player doesn't care about the content, only
// that the audio + cover paths resolve.
const playlist = [
  {
    title: "Apna Time Aayega",
    artist: "Ranvir Singh",
    src: "songs/song1.mp3",
    cover: "songs/cover1.jpg",
    freq: "91.3",
  },
  {
    title: "Bairan",
    artist: "Banjaare",
    src: "songs/song2.mp3",
    cover: "songs/cover2.jpg",
    freq: "104.7",
  },
  ];

// ---- State -------------------------------------------------------------
let currentIndex = 0;
let isPlaying = false;
let isShuffled = false;
let playOrder = playlist.map((_, i) => i); // order in which tracks are played

// ---- DOM references ------------------------------------------------------
const audio = document.getElementById("audioPlayer");

const coverArt = document.getElementById("coverArt");
const dialRing = document.getElementById("dialRing");
const trackTitle = document.getElementById("trackTitle");
const trackArtist = document.getElementById("trackArtist");
const freqNum = document.getElementById("freqNum");
const onAirBadge = document.getElementById("onAirBadge");

const playBtn = document.getElementById("playBtn");
const playIcon = document.getElementById("playIcon");
const pauseIcon = document.getElementById("pauseIcon");
const prevBtn = document.getElementById("prevBtn");
const nextBtn = document.getElementById("nextBtn");
const shuffleBtn = document.getElementById("shuffleBtn");

const volumeSlider = document.getElementById("volumeSlider");

const progressTrack = document.getElementById("progressTrack");
const progressFill = document.getElementById("progressFill");
const progressHandle = document.getElementById("progressHandle");
const timeElapsed = document.getElementById("timeElapsed");
const timeDuration = document.getElementById("timeDuration");

const visualizerCanvas = document.getElementById("visualizer");
const visualizerCtx = visualizerCanvas.getContext("2d");

const playlistEl = document.getElementById("playlist");

// A tiny inline placeholder used whenever a cover image fails to load,
// so a missing file never shows a broken-image icon.
const FALLBACK_COVER =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(`
    <svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'>
      <rect width='200' height='200' fill='#171c27'/>
      <circle cx='100' cy='100' r='34' fill='none' stroke='#4ce0d2' stroke-width='3'/>
      <circle cx='100' cy='100' r='6' fill='#4ce0d2'/>
    </svg>
  `);

// ============================================================================
// Rendering
// ============================================================================

function renderPlaylist() {
  playlistEl.innerHTML = "";

  playlist.forEach((song, index) => {
    const item = document.createElement("div");
    item.className = "playlist-item" + (index === currentIndex ? " active" : "");
    item.setAttribute("role", "button");
    item.setAttribute("tabindex", "0");

    item.innerHTML = `
      <span class="playlist-index">${String(index + 1).padStart(2, "0")}</span>
      <img class="playlist-thumb" src="${song.cover}" alt="" />
      <div class="playlist-meta">
        <div class="playlist-title">${song.title}</div>
        <div class="playlist-artist">${song.artist}</div>
      </div>
      <div class="playlist-eq"><span></span><span></span><span></span></div>
    `;

    item.querySelector(".playlist-thumb").addEventListener("error", (e) => {
      e.target.src = FALLBACK_COVER;
    });

    const selectTrack = () => loadTrack(index, { autoplay: true });
    item.addEventListener("click", selectTrack);
    item.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        selectTrack();
      }
    });

    playlistEl.appendChild(item);
  });
}

function loadTrack(index, { autoplay = false } = {}) {
  currentIndex = index;
  const song = playlist[currentIndex];

  audio.src = song.src;
  coverArt.src = song.cover;
  trackTitle.textContent = song.title;
  trackArtist.textContent = song.artist;
  freqNum.textContent = song.freq;

  document.title = `${song.title} — WVLF`;

  // refresh which playlist row is highlighted as active
  document.querySelectorAll(".playlist-item").forEach((el, i) => {
    el.classList.toggle("active", i === currentIndex);
  });

  resetProgressDisplay();

  if (autoplay) {
    play();
  } else if (isPlaying) {
    audio.play().catch(() => {});
  }
}

coverArt.addEventListener("error", () => {
  coverArt.src = FALLBACK_COVER;
});

// ============================================================================
// Transport controls
// ============================================================================

function play() {
  audio
    .play()
    .then(() => {
      isPlaying = true;
      updatePlayState();
      ensureAudioContextResumed();
    })
    .catch((err) => {
      // Autoplay can be blocked by the browser until the user interacts —
      // fail quietly rather than throwing to the console repeatedly.
      console.warn("Playback was blocked:", err.message);
    });
}

function pause() {
  audio.pause();
  isPlaying = false;
  updatePlayState();
}

function togglePlay() {
  if (isPlaying) {
    pause();
  } else {
    play();
  }
}

function updatePlayState() {
  playIcon.style.display = isPlaying ? "none" : "block";
  pauseIcon.style.display = isPlaying ? "block" : "none";
  playBtn.title = isPlaying ? "Pause" : "Play";

  playBtn.classList.toggle("playing", isPlaying);
  dialRing.classList.toggle("spinning", isPlaying);
  onAirBadge.classList.toggle("live", isPlaying);
}

function playNext() {
  const posInOrder = playOrder.indexOf(currentIndex);
  const nextPos = (posInOrder + 1) % playOrder.length;
  loadTrack(playOrder[nextPos], { autoplay: true });
}

function playPrev() {
  // If we're more than 3 seconds into the track, "previous" restarts it —
  // matching how most media players behave — otherwise it goes back a track.
  if (audio.currentTime > 3) {
    audio.currentTime = 0;
    return;
  }
  const posInOrder = playOrder.indexOf(currentIndex);
  const prevPos = (posInOrder - 1 + playOrder.length) % playOrder.length;
  loadTrack(playOrder[prevPos], { autoplay: true });
}

function toggleShuffle() {
  isShuffled = !isShuffled;
  shuffleBtn.setAttribute("aria-pressed", String(isShuffled));

  if (isShuffled) {
    const rest = playOrder.filter((i) => i !== currentIndex);
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    playOrder = [currentIndex, ...rest];
  } else {
    playOrder = playlist.map((_, i) => i);
  }
}

playBtn.addEventListener("click", togglePlay);
nextBtn.addEventListener("click", playNext);
prevBtn.addEventListener("click", playPrev);
shuffleBtn.addEventListener("click", toggleShuffle);

// Auto-play the next track once the current one finishes.
audio.addEventListener("ended", playNext);

// ============================================================================
// Volume
// ============================================================================

audio.volume = volumeSlider.value / 100;

volumeSlider.addEventListener("input", () => {
  audio.volume = volumeSlider.value / 100;
});

// ============================================================================
// Progress bar
// ============================================================================

function formatTime(seconds) {
  if (!isFinite(seconds)) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0");
  return `${m}:${s}`;
}

function resetProgressDisplay() {
  progressFill.style.width = "0%";
  progressHandle.style.left = "0%";
  timeElapsed.textContent = "0:00";
  timeDuration.textContent = "0:00";
}

audio.addEventListener("loadedmetadata", () => {
  timeDuration.textContent = formatTime(audio.duration);
});

audio.addEventListener("timeupdate", () => {
  if (!audio.duration) return;
  const pct = (audio.currentTime / audio.duration) * 100;
  progressFill.style.width = `${pct}%`;
  progressHandle.style.left = `${pct}%`;
  timeElapsed.textContent = formatTime(audio.currentTime);
});

progressTrack.addEventListener("click", (e) => {
  if (!audio.duration) return;
  const rect = progressTrack.getBoundingClientRect();
  const ratio = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
  audio.currentTime = ratio * audio.duration;
});

// ============================================================================
// Web Audio visualizer
// ============================================================================
// Draws a live frequency bar visualizer that reacts to actual playback,
// rather than a purely decorative CSS loop.

let audioCtx = null;
let analyser = null;
let sourceNode = null;
let frequencyData = null;

function setupAudioGraph() {
  if (audioCtx) return; // only wire this up once

  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 64;
  frequencyData = new Uint8Array(analyser.frequencyBinCount);

  sourceNode = audioCtx.createMediaElementSource(audio);
  sourceNode.connect(analyser);
  analyser.connect(audioCtx.destination);

  resizeVisualizer();
  drawVisualizer();
}

function ensureAudioContextResumed() {
  if (!audioCtx) {
    setupAudioGraph();
  } else if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }
}

function resizeVisualizer() {
  const rect = visualizerCanvas.getBoundingClientRect();
  visualizerCanvas.width = rect.width * window.devicePixelRatio;
  visualizerCanvas.height = rect.height * window.devicePixelRatio;
}

function drawVisualizer() {
  requestAnimationFrame(drawVisualizer);

  const width = visualizerCanvas.width;
  const height = visualizerCanvas.height;
  visualizerCtx.clearRect(0, 0, width, height);

  if (!analyser) return;

  if (isPlaying) {
    analyser.getByteFrequencyData(frequencyData);
  } else if (frequencyData) {
    // ease bars down to zero when paused instead of freezing mid-value
    frequencyData = frequencyData.map((v) => Math.max(0, v - 8));
  }

  const barCount = frequencyData.length;
  const gap = 3 * window.devicePixelRatio;
  const barWidth = width / barCount - gap;

  const gradient = visualizerCtx.createLinearGradient(0, 0, width, 0);
  gradient.addColorStop(0, "#4ce0d2");
  gradient.addColorStop(1, "#e0499a");
  visualizerCtx.fillStyle = gradient;

  for (let i = 0; i < barCount; i++) {
    const value = frequencyData[i] / 255;
    const barHeight = Math.max(2, value * height);
    const x = i * (barWidth + gap);
    const y = height - barHeight;
    visualizerCtx.fillRect(x, y, barWidth, barHeight);
  }
}

window.addEventListener("resize", resizeVisualizer);

// ============================================================================
// Init
// ============================================================================

renderPlaylist();
loadTrack(0, { autoplay: false });
resizeVisualizer();
requestAnimationFrame(drawVisualizer);