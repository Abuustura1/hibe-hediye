// --- Değişkenler ---
let audioCtx = null;
let analyser = null;
let micStream = null;
let rafId = null;
let started = false;
let lastBlowAt = 0;

const MIN_RMS = 0.01;       // ortamın çok sessiz olduğu durumlarda tetikleme
const BLOW_FACTOR = 2.2;    // RMS'in EMA'nın katı kadar olması
const COOLDOWN_MS = 1000;   // tekrar tetikleme gecikmesi
const EMA_ALPHA = 0.08;     // hareketli ortalama katsayısı

// --- DOM elemanları ---
const startBtn = document.getElementById('startBtn');
const manualBtn = document.getElementById('manualBtn');
const resetBtn = document.getElementById('resetBtn');
const caption = document.getElementById('caption');

const candle1 = document.getElementById('c1');
const candle2 = document.getElementById('c2');
const candles = [candle1, candle2];

// --- Yardımcı fonksiyonlar ---
function rmsFromFloat32(buffer){
  let sum = 0;
  for(let i=0;i<buffer.length;i++){
    const v = buffer[i];
    sum += v*v;
  }
  return Math.sqrt(sum / buffer.length);
}

// Yazı efektini harf harf gösterir
function typeEffect(text){
  caption.textContent = "";
  let i = 0;
  const interval = setInterval(() => {
    caption.textContent += text.charAt(i);
    i++;
    if(i >= text.length) clearInterval(interval);
  }, 80);
}

// Alkış sesi oluşturma
function playClap(){
  if(!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if(audioCtx.state === 'suspended') audioCtx.resume();

  const length = audioCtx.sampleRate * 0.8; // 0.8 saniye
  const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);

  for(let i=0; i<length; i++){
    data[i] = (Math.random()*2-1) * Math.pow(1 - i/length, 3); // beyaz gürültü
  }

  const source = audioCtx.createBufferSource();
  source.buffer = buffer;
  source.connect(audioCtx.destination);
  source.start();
}

// --- Üfleme algılandığında çalışacak ---
function onBlowDetected(){
  if(candle1.classList.contains('candle-extinguished')) return;

  // Mumları söndür
  candles.forEach(c => c.classList.add('candle-extinguished'));

  // Yazıyı göster
  caption.classList.add('visible');
  typeEffect("İyi ki doğdun canım hibemm 🤍🎈");

  // Alkış sesi çal
  const clapAudio = document.getElementById('clapSound');
  if(clapAudio){
    clapAudio.currentTime = 0;
    clapAudio.play();
  }
}


// --- Manuel söndürme ---
function manualBlow(){
  onBlowDetected();
}

// --- Sıfırlama ---
function resetAll(){
  location.reload(); // siteyi baştan başlatır
}

// --- Başlat: mikrofon ve döngü ---
async function startAll(){
  if(started) return;
  started = true;
  startBtn.disabled = true;

  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if(audioCtx.state === 'suspended') await audioCtx.resume();

  try{
    micStream = await navigator.mediaDevices.getUserMedia({audio:true});
  }catch(e){
    // Mikrofon izin verilmezse manuel tuşlar görünür
    manualBtn.style.display = 'inline-block';
    resetBtn.style.display = 'inline-block';
    return;
  }

  manualBtn.style.display = 'inline-block';
  resetBtn.style.display = 'inline-block';

  const source = audioCtx.createMediaStreamSource(micStream);
  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 2048;
  source.connect(analyser);

  const buffer = new Float32Array(analyser.fftSize);
  let ema = 0;

  function loop(){
    analyser.getFloatTimeDomainData(buffer);
    const rms = rmsFromFloat32(buffer);

    if(!ema) ema = rms;
    ema = (1 - EMA_ALPHA) * ema + EMA_ALPHA * rms;

    const now = performance.now();
    if(rms > MIN_RMS && rms > ema * BLOW_FACTOR){
      if(now - lastBlowAt > COOLDOWN_MS){
        onBlowDetected();
        lastBlowAt = now;
      }
    }

    rafId = requestAnimationFrame(loop);
  }

  rafId = requestAnimationFrame(loop);
}

// --- Event listenerlar ---
startBtn.addEventListener('click', startAll);
manualBtn.addEventListener('click', manualBlow);
resetBtn.addEventListener('click', resetAll);

window.addEventListener('beforeunload', () => {
  if(micStream) micStream.getTracks().forEach(t => t.stop());
  if(rafId) cancelAnimationFrame(rafId);
});
