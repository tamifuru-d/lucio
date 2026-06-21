(function () {
  const R2 = typeof R2_BASE !== "undefined" ? R2_BASE : "";

  let playlist = [];
  let currentIndex = -1;
  let isPlaying = false;

  // 2つのaudio要素を交互に使ってギャップレス再生
  const audioA = new Audio();
  const audioB = new Audio();
  audioA.preload = "auto";
  audioB.preload = "auto";
  let active = audioA;
  let standby = audioB;

  window.__lucio = { get active() { return active; }, get standby() { return standby; }, get playlist() { return playlist; } };

  const elTitle = document.getElementById("track-title");
  const elStatus = document.getElementById("track-status");
  const elBtnPlay = document.getElementById("btn-play");
  const elBtnSkip = document.getElementById("btn-skip");
  const elFill = document.getElementById("progress-fill");
  const elCurrent = document.getElementById("time-current");
  const elTotal = document.getElementById("time-total");
  const elVolume = document.getElementById("volume");

  function fmt(sec) {
    if (!isFinite(sec)) return "0:00";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  }

  function pickRandom(exclude) {
    if (playlist.length === 0) return -1;
    if (playlist.length === 1) return 0;
    let idx;
    do { idx = Math.floor(Math.random() * playlist.length); }
    while (idx === exclude);
    return idx;
  }

  function trackName(filename) {
    const base = filename.split("/").pop();
    return base.replace(/\.[^.]+$/, "");
  }

  function encodePath(p) {
    return p.split("/").map(encodeURIComponent).join("/");
  }

  function loadTrack(audioEl, idx) {
    if (idx < 0 || idx >= playlist.length) return;
    audioEl.src = `${R2}/${encodePath(playlist[idx])}`;
    audioEl.load();
  }

  function playNext(forceIndex) {
    const nextIndex = forceIndex !== undefined ? forceIndex : pickRandom(currentIndex);
    if (nextIndex < 0) {
      elStatus.textContent = "プレイリストが空です — mp3をR2にアップロードしてください";
      return;
    }

    // standbyに次の次をプリロードしておく
    const afterNext = pickRandom(nextIndex);

    active.volume = elVolume.value;
    active.src = `${R2}/${encodePath(playlist[nextIndex])}`;
    active.load();
    active.play().then(() => {
      currentIndex = nextIndex;
      elTitle.textContent = trackName(playlist[nextIndex]);
      elStatus.textContent = "ON AIR";
      elBtnSkip.disabled = false;

      // standbyをプリロード
      if (afterNext >= 0) loadTrack(standby, afterNext);
    }).catch((e) => {
      elStatus.textContent = "再生エラー — ファイルを確認してください";
      console.error(e);
    });
  }

  function swapAndPlay() {
    // activeとstandbyを入れ替えてシームレスに次へ
    const prev = active;
    active = standby;
    standby = prev;
    standby.pause();

    active.volume = elVolume.value;
    // standbyにプリロード済みのsrcがある場合はそのまま再生
    active.play().then(() => {
      const name = active.src.split("/").pop();
      elTitle.textContent = trackName(decodeURIComponent(name));
      elStatus.textContent = "ON AIR";

      // 次の次をプリロード
      const afterIdx = pickRandom(currentIndex);
      if (afterIdx >= 0) loadTrack(standby, afterIdx);
    }).catch(() => {
      // standbyの準備ができていなければ通常再生へ
      playNext();
    });
  }

  // 再生終了時に次へ
  audioA.addEventListener("ended", swapAndPlay);
  audioB.addEventListener("ended", swapAndPlay);

  // プログレスバー更新(timeupdateイベントで駆動)
  function refreshProgress() {
    const audio = active;
    if (audio.duration && isFinite(audio.duration)) {
      const pct = (audio.currentTime / audio.duration) * 100;
      elFill.style.width = pct + "%";
      elCurrent.textContent = fmt(audio.currentTime);
      elTotal.textContent = fmt(audio.duration);
    }
  }
  audioA.addEventListener("timeupdate", refreshProgress);
  audioB.addEventListener("timeupdate", refreshProgress);
  audioA.addEventListener("loadedmetadata", refreshProgress);
  audioB.addEventListener("loadedmetadata", refreshProgress);

  // 音量
  elVolume.addEventListener("input", () => {
    active.volume = elVolume.value;
    standby.volume = elVolume.value;
  });

  // 再生ボタン
  elBtnPlay.addEventListener("click", () => {
    if (!isPlaying) {
      isPlaying = true;
      elBtnPlay.textContent = "停止";
      if (playlist.length === 0) {
        elStatus.textContent = "プレイリスト読み込み中...";
        fetchPlaylist().then(() => playNext());
      } else {
        if (active.paused && active.src) {
          active.play();
        } else {
          playNext();
        }
      }
    } else {
      isPlaying = false;
      active.pause();
      elBtnPlay.textContent = "再生を再開";
      elStatus.textContent = "一時停止中";
    }
  });

  // スキップボタン
  elBtnSkip.addEventListener("click", () => {
    playNext();
  });

  async function fetchPlaylist() {
    try {
      const res = await fetch("playlist.json");
      playlist = await res.json();
      if (playlist.length === 0) {
        elStatus.textContent = "プレイリストが空です — mp3をR2にアップロードしてください";
      }
    } catch (e) {
      elStatus.textContent = "playlist.json の読み込みに失敗しました";
      console.error(e);
    }
  }

  // 起動時にプレイリストだけ先読み
  fetchPlaylist();
})();
