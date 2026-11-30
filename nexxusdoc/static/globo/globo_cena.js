/* Visão geral › globo: cena de abertura e passagem por modal (26/11/2026, pedido do usuário: "antes do surgimento do mundo,
   uma breve animação de avião e navio passando, até surgir o globo; extremamente impactante"; e, ao escolher Marítimo ou
   Aéreo no filtro, o mesmo navio ou avião passa pelo globo).
   Tudo em canvas 2D desenhado à mão (sem imagem nem biblioteca): mar ao amanhecer com ondas em perspectiva e reflexo do sol,
   porta-contêiner com esteira e fumaça, avião com rastro de condensação e luzes de navegação; a câmera sobe, o horizonte se
   curva e vira o planeta, no tamanho exato em que o globo real nasce, e o globo assume. Na passagem, o navio (rota por mar)
   ou o avião cruzam o quadro ao lado do globo, de passagem. Roda só durante a animação (requestAnimationFrame) e some; para se a página sai da tela. */
window.nexusGloboCena = (() => {
const TAU = Math.PI * 2;
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
const seg = (t, a, b) => cl((t - a) / (b - a), 0, 1);
const lerp = (a, b, t) => a + (b - a) * t;
const eio = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const eo = t => 1 - Math.pow(1 - t, 3);
const ei = t => t * t;
const reduz = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
// paleta: mesma do sistema (verde-escuro, lima) com contêineres em tons sóbrios
const LIME = '#b5dc3c', LIME_HI = '#e2ff7a', MAR = '#4cc9f0', AER = '#f4b740';
const CONT = ['#2F5D8A', '#8A4B3B', '#9AA6A0', '#6F8F3A', '#D8DFDA', '#3D6B78', '#A8742E', '#4E4A7C', '#2E7465', '#B9533F'];
let semente = 7;
const rnd = () => { semente = (semente * 16807) % 2147483647; return (semente - 1) / 2147483646; };

/* ------------------------------------------------------------------ sprites (desenhados uma vez em canvas fora da tela) */
function tela(w, h) { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; }

// Porta-contêiner de lado, proa para a direita. Devolve {c, wl, L} (wl = linha d'água em px no sprite)
function navioLado(L) {
  const u = L / 100, pad = 4 * u, Hs = 46 * u, c = tela(L + pad * 2, Hs), x = c.getContext('2d');
  const wl = 36 * u;  // linha d'água
  x.translate(pad, 0);
  semente = 11;
  // contêineres (atrás do casco, apoiados no convés)
  const convés = y => wl - 9 * u + y;
  const bays = 15, x0 = 18 * u, x1 = 86 * u, bw = (x1 - x0) / bays, ch = 2.55 * u;
  for (let i = 0; i < bays; i++) {
    const base = Math.round(4 + 2.4 * Math.sin(Math.PI * (i + .5) / bays) - rnd() * 1.6);
    for (let k = 0; k < base; k++) {
      const bx = x0 + i * bw + .25 * u, by = convés(-(k + 1) * ch), cor = CONT[Math.floor(rnd() * CONT.length)];
      const g = x.createLinearGradient(0, by, 0, by + ch); g.addColorStop(0, cor); g.addColorStop(1, sombra(cor, .72));
      x.fillStyle = g; x.fillRect(bx, by, bw - .5 * u, ch - .35 * u);
      x.fillStyle = 'rgba(255,255,255,.10)'; x.fillRect(bx, by, bw - .5 * u, .35 * u);
      x.strokeStyle = 'rgba(0,0,0,.16)'; x.lineWidth = Math.max(.5, .12 * u);
      for (let v = bx + .7 * u; v < bx + bw - .8 * u; v += .7 * u) { x.beginPath(); x.moveTo(v, by + .3 * u); x.lineTo(v, by + ch - .5 * u); x.stroke(); }
    }
    if (i % 2 === 0) { x.fillStyle = '#26333d'; x.fillRect(x0 + i * bw - .15 * u, convés(-3.2 * u), .3 * u, 3.2 * u); }  // pontes de peação
  }
  // superestrutura (popa): bloco branco com faixas de janelas e passadiço
  const sx = 4 * u, sw = 10.5 * u, stop = convés(-27 * u);
  let g = x.createLinearGradient(sx, 0, sx + sw, 0); g.addColorStop(0, '#f4f7f5'); g.addColorStop(1, '#b9c5bf');
  x.fillStyle = g; x.fillRect(sx, stop, sw, convés(0) - stop);
  for (let r = 0; r < 6; r++) { x.fillStyle = 'rgba(16,30,40,.75)'; x.fillRect(sx + .8 * u, stop + 3.2 * u + r * 3.6 * u, sw - 1.6 * u, 1.1 * u); }
  x.fillStyle = '#eef3f0'; x.fillRect(sx - 2.2 * u, stop - .2 * u, sw + 4.4 * u, 2.4 * u);  // asas do passadiço
  g = x.createLinearGradient(0, stop, 0, stop + 1.6 * u); g.addColorStop(0, '#0b1a24'); g.addColorStop(1, '#2c5a72');
  x.fillStyle = g; x.fillRect(sx - 1.8 * u, stop + .4 * u, sw + 3.6 * u, 1.3 * u);
  x.fillStyle = LIME_HI; for (let w = 0; w < 7; w++) x.fillRect(sx - 1.2 * u + w * 2.1 * u, stop + .75 * u, .6 * u, .5 * u);  // luzes acesas
  x.fillStyle = '#d7dfdb'; x.fillRect(sx + 4.6 * u, stop - 6 * u, .5 * u, 6 * u); x.fillRect(sx + 2.6 * u, stop - 4.4 * u, 4.6 * u, .45 * u);  // mastro e radar
  // chaminé com faixa lima
  const fx = 1.6 * u, fw = 3.6 * u, ftop = stop - 3.2 * u;
  x.fillStyle = '#1b2a33'; x.beginPath(); x.moveTo(fx, convés(0)); x.lineTo(fx + .6 * u, ftop); x.lineTo(fx + fw, ftop); x.lineTo(fx + fw, convés(0)); x.fill();
  x.fillStyle = LIME; x.fillRect(fx + .5 * u, ftop + 1.6 * u, fw - .5 * u, 1.3 * u);
  // casco: popa (x=0) reta, proa lançada com bojo, tosamento para a proa
  x.beginPath();
  x.moveTo(0, convés(-.6 * u));
  x.lineTo(1.4 * u, wl + 1.5 * u);
  x.lineTo(90 * u, wl + 1.5 * u);
  x.quadraticCurveTo(97.5 * u, wl - .5 * u, 100 * u, convés(-2.4 * u));
  x.lineTo(84 * u, convés(-1.1 * u));
  x.lineTo(0, convés(-.6 * u));
  x.closePath();
  g = x.createLinearGradient(0, convés(-2 * u), 0, wl + 1.5 * u); g.addColorStop(0, '#34485a'); g.addColorStop(.35, '#1b2833'); g.addColorStop(1, '#0a121a');
  x.fillStyle = g; x.fill();
  x.save(); x.clip();
  x.fillStyle = LIME; x.fillRect(0, wl - 1.25 * u, L, 1.1 * u);  // faixa lima na linha d'água (marca)
  x.fillStyle = '#6b2a22'; x.fillRect(0, wl - .15 * u, L, 3 * u);  // obras vivas
  x.fillStyle = 'rgba(255,255,255,.28)'; x.fillRect(0, convés(-1.4 * u), L, .35 * u);  // brilho da borda
  x.restore();
  x.fillStyle = 'rgba(255,255,255,.82)'; x.font = `600 ${1.7 * u}px Inter, Segoe UI, sans-serif`; x.textBaseline = 'middle';
  x.fillText('GRUPO SBF - FISIA E CENTAURO', 58 * u, convés(4.2 * u));
  // âncora e luz de proa
  x.fillStyle = '#9fb0b8'; x.beginPath(); x.arc(93.5 * u, convés(2.2 * u), .55 * u, 0, TAU); x.fill();
  return {c, wl, L, pad, u, funil: [pad + fx + fw / 2, ftop], popa: [pad + 1 * u, wl], proa: [pad + 98 * u, wl - .5 * u]};
}

// Avião de lado (3/4 por baixo), nariz para a ESQUERDA
function aviaoLado(P) {
  const v = P / 100, pad = 8 * v, Wc = P + pad * 2, Hc = 46 * v, c = tela(Wc, Hc), x = c.getContext('2d');
  const cy = 24 * v; x.translate(pad, 0);
  // asa do outro lado (aparece acima da fuselagem)
  x.fillStyle = '#8796a0'; x.beginPath(); x.moveTo(40 * v, cy - 2.6 * v); x.lineTo(58 * v, cy - 2.6 * v); x.lineTo(70 * v, cy - 11 * v); x.lineTo(65 * v, cy - 11 * v); x.closePath(); x.fill();
  // estabilizador do outro lado
  x.fillStyle = '#8f9da6'; x.beginPath(); x.moveTo(86 * v, cy - 1 * v); x.lineTo(95 * v, cy - 1 * v); x.lineTo(100 * v, cy - 5 * v); x.lineTo(96.5 * v, cy - 5 * v); x.closePath(); x.fill();
  // deriva com a marca (lima)
  let g = x.createLinearGradient(0, cy - 24 * v, 0, cy); g.addColorStop(0, LIME_HI); g.addColorStop(1, '#6f9a2a');
  x.fillStyle = g; x.beginPath(); x.moveTo(82 * v, cy - 3 * v); x.lineTo(95 * v, cy - 3 * v); x.lineTo(101 * v, cy - 23 * v); x.lineTo(94.5 * v, cy - 23 * v); x.closePath(); x.fill();
  x.fillStyle = 'rgba(255,255,255,.85)'; x.beginPath(); x.moveTo(91 * v, cy - 9 * v); x.lineTo(95.6 * v, cy - 9 * v); x.lineTo(97.6 * v, cy - 15 * v); x.lineTo(93 * v, cy - 15 * v); x.closePath(); x.fill();
  // fuselagem
  x.beginPath();
  x.moveTo(5 * v, cy + 1.2 * v);
  x.bezierCurveTo(5 * v, cy - 3.8 * v, 10 * v, cy - 4.6 * v, 18 * v, cy - 4.6 * v);
  x.lineTo(84 * v, cy - 4.2 * v);
  x.quadraticCurveTo(95 * v, cy - 4 * v, 100 * v, cy - 2.6 * v);
  x.lineTo(100 * v, cy - .8 * v);
  x.quadraticCurveTo(92 * v, cy + 3.2 * v, 80 * v, cy + 4.4 * v);
  x.lineTo(16 * v, cy + 4.6 * v);
  x.bezierCurveTo(9 * v, cy + 4.6 * v, 5 * v, cy + 3.6 * v, 5 * v, cy + 1.2 * v);
  x.closePath();
  g = x.createLinearGradient(0, cy - 4.6 * v, 0, cy + 4.6 * v); g.addColorStop(0, '#ffffff'); g.addColorStop(.45, '#e9eff2'); g.addColorStop(1, '#9fadb6');
  x.fillStyle = g; x.fill();
  x.save(); x.clip();
  x.fillStyle = LIME; x.fillRect(0, cy + .7 * v, P, .9 * v);  // faixa lima
  x.fillStyle = '#1d3340'; x.fillRect(0, cy + 2.6 * v, P, 2 * v);  // barriga escura
  x.restore();
  x.fillStyle = '#17252f';  // janelas
  for (let w = 19; w < 78; w += 2.1) { x.beginPath(); x.ellipse(w * v, cy - 1.7 * v, .42 * v, .62 * v, 0, 0, TAU); x.fill(); }
  g = x.createLinearGradient(7 * v, cy - 3 * v, 12 * v, cy - 1 * v); g.addColorStop(0, '#0b1720'); g.addColorStop(1, '#3a6a86');
  x.fillStyle = g; x.beginPath(); x.moveTo(7 * v, cy - 1.3 * v); x.lineTo(9.5 * v, cy - 3.3 * v); x.lineTo(13.2 * v, cy - 3.4 * v); x.lineTo(13 * v, cy - 1.5 * v); x.closePath(); x.fill();
  // asa deste lado (para baixo e para trás) e motor
  g = x.createLinearGradient(0, cy, 0, cy + 15 * v); g.addColorStop(0, '#c6d1d7'); g.addColorStop(1, '#7c8a93');
  x.fillStyle = g; x.beginPath(); x.moveTo(36 * v, cy + 2 * v); x.lineTo(57 * v, cy + 2 * v); x.lineTo(73 * v, cy + 16 * v); x.lineTo(67.5 * v, cy + 16 * v); x.closePath(); x.fill();
  x.fillStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.moveTo(36 * v, cy + 2 * v); x.lineTo(57 * v, cy + 2 * v); x.lineTo(57.8 * v, cy + 2.8 * v); x.lineTo(37 * v, cy + 2.8 * v); x.closePath(); x.fill();
  g = x.createLinearGradient(0, cy + 6 * v, 0, cy + 11 * v); g.addColorStop(0, '#eef2f4'); g.addColorStop(1, '#8a979f');
  x.fillStyle = g; x.beginPath(); x.ellipse(50 * v, cy + 8.6 * v, 6 * v, 2.3 * v, 0, 0, TAU); x.fill();
  x.fillStyle = '#0e1820'; x.beginPath(); x.ellipse(44.4 * v, cy + 8.6 * v, .9 * v, 2 * v, 0, 0, TAU); x.fill();
  x.fillStyle = LIME; x.fillRect(51 * v, cy + 7.6 * v, 3 * v, .6 * v);
  // estabilizador deste lado
  x.fillStyle = '#b8c4ca'; x.beginPath(); x.moveTo(85 * v, cy + .6 * v); x.lineTo(95 * v, cy + .6 * v); x.lineTo(101 * v, cy + 6 * v); x.lineTo(97.4 * v, cy + 6 * v); x.closePath(); x.fill();
  return {c, v, pad, cy, motor: [pad + 56 * v, cy + 8.6 * v], ponta: [pad + 72 * v, cy + 16 * v], cauda: [pad + 98 * v, cy - 22 * v],
          ponta2: [pad + 69 * v, cy - 11 * v]};
}

// Caminhão (cavalo + carreta com contêiner), de lado, cabine para a ESQUERDA. Rodas desenhadas a cada quadro (giram).
function caminhaoLado(T) {
  const w = T / 100, Hc = 44 * w, c = tela(T + 4, Hc), x = c.getContext('2d'), chao = 40 * w;
  x.translate(2, 0);
  // contêiner na carreta
  let g = x.createLinearGradient(0, 6 * w, 0, 28 * w); g.addColorStop(0, '#4a525a'); g.addColorStop(.55, '#30363c'); g.addColorStop(1, '#1d2226');  // baú preto em gradiente, não tão preto (pedido do usuário)
  x.fillStyle = g; x.fillRect(25 * w, 6 * w, 73 * w, 22.5 * w);
  x.strokeStyle = 'rgba(0,0,0,.22)'; x.lineWidth = Math.max(.6, .25 * w);
  for (let v = 27 * w; v < 97 * w; v += 1.6 * w) { x.beginPath(); x.moveTo(v, 7 * w); x.lineTo(v, 27.5 * w); x.stroke(); }
  x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(25 * w, 6 * w, 73 * w, .8 * w);
  x.fillStyle = LIME; x.fillRect(25 * w, 24.6 * w, 73 * w, 1.2 * w);
  x.fillStyle = 'rgba(255,255,255,.95)'; x.font = `800 ${6.2 * w}px Inter, Segoe UI, sans-serif`; x.textBaseline = 'middle'; x.textAlign = 'center';
  x.fillText('GRUPO SBF', 61.5 * w, 14.6 * w);
  x.font = `600 ${3.1 * w}px Inter, Segoe UI, sans-serif`; x.fillStyle = 'rgba(255,255,255,.92)';
  x.fillText('FISIA  ·  CENTAURO', 61.5 * w, 20.8 * w); x.textAlign = 'left';
  // chassi da carreta e para-choque
  x.fillStyle = '#1a242b'; x.fillRect(22 * w, 28.5 * w, 77 * w, 3.2 * w); x.fillRect(96 * w, 31 * w, 3 * w, 3.5 * w);
  x.fillStyle = '#ff5a4f'; x.fillRect(97.4 * w, 29 * w, 1.6 * w, 1.6 * w);  // lanterna
  // cavalo mecânico: cabine com para-brisa inclinado
  x.beginPath();
  x.moveTo(1 * w, 34 * w); x.lineTo(1 * w, 17 * w); x.lineTo(5.5 * w, 9 * w); x.lineTo(19 * w, 8 * w); x.lineTo(20.5 * w, 9.5 * w); x.lineTo(20.5 * w, 34 * w); x.closePath();
  g = x.createLinearGradient(0, 8 * w, 0, 34 * w); g.addColorStop(0, '#ffffff'); g.addColorStop(.6, '#dfe7ea'); g.addColorStop(1, '#9aa8b0');
  x.fillStyle = g; x.fill();
  x.fillStyle = '#0d1c26'; x.beginPath(); x.moveTo(2.2 * w, 17 * w); x.lineTo(6.2 * w, 10.4 * w); x.lineTo(11 * w, 10.2 * w); x.lineTo(11 * w, 17.2 * w); x.closePath(); x.fill();  // para-brisa
  g = x.createLinearGradient(2 * w, 10 * w, 9 * w, 17 * w); g.addColorStop(0, 'rgba(120,200,232,.45)'); g.addColorStop(1, 'rgba(120,200,232,0)');
  x.fillStyle = g; x.beginPath(); x.moveTo(2.2 * w, 17 * w); x.lineTo(6.2 * w, 10.4 * w); x.lineTo(8 * w, 10.4 * w); x.lineTo(4.5 * w, 17 * w); x.closePath(); x.fill();
  x.fillStyle = '#0d1c26'; x.fillRect(12.5 * w, 10.6 * w, 6.4 * w, 6 * w);  // janela da porta
  x.fillStyle = LIME; x.fillRect(1 * w, 22 * w, 19.5 * w, 1.6 * w);  // faixa da marca
  x.fillStyle = '#263540'; x.fillRect(.4 * w, 26 * w, 3 * w, 6 * w);  // grade
  // roda dianteira encaixada como num caminhão de verdade (pedidos do usuário): vão recortado na lataria, caixa de roda
  // escura por dentro, borda do para-lama e folga uniforme em volta do pneu; para-choque na frente, tanque e para-barro atrás
  const RR = 5 * w, CY = 40 * w - RR, vao = RR + 1.1 * w, FX = 11 * w;
  x.save(); x.globalCompositeOperation = 'destination-out';                                   // recorta o vão na lataria
  x.beginPath(); x.arc(FX, CY, vao, Math.PI, TAU); x.lineTo(FX + vao, 40 * w); x.lineTo(FX - vao, 40 * w); x.closePath(); x.fill();
  x.restore();
  let gv = x.createRadialGradient(FX, CY, RR * .5, FX, CY, vao);                               // caixa de roda
  gv.addColorStop(0, '#04080b'); gv.addColorStop(1, '#151d23');
  x.fillStyle = gv; x.beginPath(); x.arc(FX, CY, vao, Math.PI, TAU); x.lineTo(FX + vao, 34.3 * w); x.lineTo(FX - vao, 34.3 * w); x.closePath(); x.fill();
  x.strokeStyle = '#f2f6f8'; x.lineWidth = Math.max(1.2, .6 * w);                                // borda do para-lama
  x.beginPath(); x.arc(FX, CY, vao + .3 * w, Math.PI + .06, TAU - .06); x.stroke();
  x.strokeStyle = 'rgba(0,0,0,.4)'; x.lineWidth = Math.max(.6, .25 * w);
  x.beginPath(); x.arc(FX, CY, vao - .15 * w, Math.PI + .08, TAU - .08); x.stroke();
  x.fillStyle = '#1a242b'; x.fillRect(0, 31.6 * w, FX - vao - .4 * w, 2.9 * w);                 // para-choque
  x.fillStyle = '#ffd98a'; x.fillRect(.3 * w, 27.6 * w, 1.6 * w, 1.6 * w);                     // farol
  gv = x.createLinearGradient(0, 29.2 * w, 0, 34 * w); gv.addColorStop(0, '#e3e9ec'); gv.addColorStop(1, '#7c8a92');   // tanque
  x.fillStyle = gv; x.fillRect(FX + vao + .9 * w, 29.2 * w, 6 * w, 4.8 * w);
  x.fillStyle = 'rgba(0,0,0,.35)';
  x.fillRect(FX + vao + 2.4 * w, 29.2 * w, .4 * w, 4.8 * w); x.fillRect(FX + vao + 5 * w, 29.2 * w, .4 * w, 4.8 * w);
  x.fillStyle = '#1a242b'; x.fillRect(FX + vao + .2 * w, 33 * w, .8 * w, 5.6 * w);             // para-barro
  x.fillRect(FX + vao + 6.9 * w, 30.4 * w, 3 * w, 2.6 * w);                                     // chassi até o eixo de tração

  x.fillStyle = '#9fb0b8'; x.fillRect(20.5 * w, 6 * w, 1.2 * w, 10 * w);  // escape
  return {c, w, chao, rodas: [11, 31.5, 42.5, 80, 91].map(v => [v * w, 35 * w]), r: 5 * w,
          farol: [1 * w, 28.5 * w]};
}
// Roda de caminhão: pneu com volume, aro metálico, miolo, calota e porcas (giram com o caminhão)
function roda(x, cx, cy, r, giro) {
  let g = x.createRadialGradient(cx - r * .2, cy - r * .25, r * .2, cx, cy, r);
  g.addColorStop(0, '#2e353b'); g.addColorStop(.75, '#11171b'); g.addColorStop(1, '#030507');
  x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill();
  x.strokeStyle = 'rgba(255,255,255,.07)'; x.lineWidth = Math.max(.6, r * .06); x.beginPath(); x.arc(cx, cy, r * .86, 0, TAU); x.stroke();
  g = x.createLinearGradient(cx, cy - r * .6, cx, cy + r * .6); g.addColorStop(0, '#e6ecef'); g.addColorStop(.5, '#a7b3ba'); g.addColorStop(1, '#5f6c74');
  x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r * .6, 0, TAU); x.fill();
  x.fillStyle = '#39444b'; x.beginPath(); x.arc(cx, cy, r * .42, 0, TAU); x.fill();
  g = x.createRadialGradient(cx - r * .06, cy - r * .08, 0, cx, cy, r * .24); g.addColorStop(0, '#f1f5f7'); g.addColorStop(1, '#8e9ba3');
  x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r * .24, 0, TAU); x.fill();
  x.fillStyle = '#20292f';
  for (let s = 0; s < 8; s++) { const a = giro + s * TAU / 8; x.beginPath(); x.arc(cx + Math.cos(a) * r * .33, cy + Math.sin(a) * r * .33, Math.max(.6, r * .055), 0, TAU); x.fill(); }
}
function sombra(hex, k) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return `rgb(${Math.round(r * k)},${Math.round(g * k)},${Math.round(b * k)})`;
}

/* ------------------------------------------------------------------ abertura */
let atual = null;
// raio do globo na tela para a altitude da câmera (Three.js: fov vertical; R = 100 no globe.gl)
function raioNaTela(H, alt, fov = 50) {
  const ang = Math.asin(1 / (1 + alt));
  return (H / 2) * Math.tan(ang) / Math.tan(fov * Math.PI / 360);
}

function abertura(card, opt = {}) {
  if (reduz() || card.clientWidth < 50) { opt.onRevelar && opt.onRevelar(); opt.onFim && opt.onFim(); return null; }
  parar();
  const cv = document.createElement('canvas');
  cv.className = 'gl-cena';
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:40;cursor:pointer;display:block';
  cv.setAttribute('aria-hidden', 'true');
  card.appendChild(cv);
  const dpr = Math.min(1.6, window.devicePixelRatio || 1);
  let W = card.clientWidth, H = card.clientHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  const x = cv.getContext('2d'); x.scale(dpr, dpr);
  const gx = W / 2, gy = H / 2, gr = opt.raio || raioNaTela(H, 5.2);
  const DUR = 7.6, REVELA = 6.1;
  const hz = H * .6;                      // horizonte
  const sol = [W * .76, hz - 6];
  const L = Math.min(W * .40, 620), nav = navioLado(L);
  const P = Math.min(W * .19, 300), av = aviaoLado(P);
  const T = Math.min(W * .2, 300), cam = caminhaoLado(T);   // caminhão no cais (a última perna, até o CD)
  const R0 = Math.max(W, H) * 7;          // raio do "planeta" visto do mar (curvatura sutil)
  const estrelas = Array.from({length: 170}, () => [Math.random() * W, Math.random() * hz * .95, Math.random() * 1.3 + .2, Math.random() * TAU]);
  const espuma = [], fumaca = [], rastro = [], brilhos = [];
  // opt.pronto: a cena é montada na pré-carga (atrás da tela de carregamento), pintada no 1º quadro e parada; anda no
  // mesmo quadro em que a Visão geral aparece (pedido do usuário: sem demora e sem "carregando")
  let t0 = performance.now(), ultimo = t0, revelou = false, acabou = false, pular = 0, esperando = !!opt.pronto, pintou = false;
  const fim = () => {
    if (acabou) return; acabou = true; cancelAnimationFrame(atual && atual.raf);
    cv.remove(); atual = null;
    if (!revelou) { revelou = true; opt.onRevelar && opt.onRevelar(); }
    opt.onFim && opt.onFim();
  };
  cv.addEventListener('click', () => { if (!pular) pular = performance.now(); });  // clique: pula para o fim
  atual = {cv, fim, raf: 0};

  function frame(now) {
    if (acabou) return;
    if (esperando) {
      if (!card.isConnected) { fim(); return; }
      if (opt.pronto()) { esperando = false; t0 = now; ultimo = now; }
      else { if (!pintou) { desenha(0, 0); pintou = true; } atual.raf = requestAnimationFrame(frame); return; }
    }
    if (!card.isConnected || document.hidden || card.offsetParent === null) { fim(); return; }
    let t = (now - t0) / 1000;
    if (pular) { const k = (now - pular) / 1000; t = Math.max(t, lerp(t, DUR, cl(k / .5, 0, 1))); if (k > .55) { fim(); return; } }
    const dt = cl((now - ultimo) / 1000, 0, .05); ultimo = Math.max(ultimo, now); t = Math.max(0, t);
    if (!revelou && t >= REVELA) { revelou = true; opt.onRevelar && opt.onRevelar(); }
    if (t >= DUR) { fim(); return; }
    desenha(t, dt);
    atual.raf = requestAnimationFrame(frame);
  }

  function desenha(t, dt) {
    const p = eio(seg(t, 5.0, 6.7));                       // subida da câmera: mar vira planeta
    const R = Math.exp(lerp(Math.log(R0), Math.log(gr), p));
    const topo = lerp(hz, gy - gr, p), cx = lerp(W / 2, gx, p), cy = topo + R;
    const fadeIn = eo(seg(t, 0, .35)), saida = 1 - seg(t, REVELA, DUR);
    x.clearRect(0, 0, W, H);
    x.globalAlpha = saida;
    // céu → espaço (no fim, o fundo do próprio quadro)
    const ceu = x.createLinearGradient(0, 0, 0, H);
    ceu.addColorStop(0, '#02070d'); ceu.addColorStop(.42, mixc('#082236', '#051220', p)); ceu.addColorStop(.6, mixc('#1b5266', '#0a2133', p)); ceu.addColorStop(1, '#03101a');
    x.fillStyle = ceu; x.fillRect(0, 0, W, H);
    // estrelas (somem no clarão do amanhecer e voltam no espaço)
    const brilhoSol = (1 - p) * fadeIn;
    for (const s of estrelas) {
      const a = (.25 + .55 * (.5 + .5 * Math.sin(t * 2.2 + s[3]))) * (1 - .55 * brilhoSol * (1 - s[1] / hz)) * fadeIn;
      x.fillStyle = `rgba(230,244,255,${a.toFixed(3)})`; x.fillRect(s[0], s[1] * (1 - p * .2), s[2], s[2]);
    }
    // amanhecer: halo do sol no horizonte + raios
    if (brilhoSol > .01) {
      const [sx, sy] = [lerp(sol[0], cx + R * .55, p), lerp(sol[1], topo, p)];
      let g = x.createRadialGradient(sx, sy, 0, sx, sy, W * .55);
      g.addColorStop(0, `rgba(226,255,122,${.55 * brilhoSol})`); g.addColorStop(.12, `rgba(181,220,60,${.32 * brilhoSol})`);
      g.addColorStop(.4, `rgba(76,201,240,${.12 * brilhoSol})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      x.save(); x.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI / 2 + (i - 3) * .32 + Math.sin(t * .4 + i) * .04, len = H * (.7 + .25 * Math.sin(i * 1.7));
        const gr2 = x.createLinearGradient(sx, sy, sx + Math.cos(a) * len, sy + Math.sin(a) * len);
        gr2.addColorStop(0, `rgba(226,255,122,${.09 * brilhoSol})`); gr2.addColorStop(1, 'rgba(226,255,122,0)');
        x.fillStyle = gr2; x.beginPath(); x.moveTo(sx, sy);
        x.lineTo(sx + Math.cos(a - .05) * len, sy + Math.sin(a - .05) * len); x.lineTo(sx + Math.cos(a + .05) * len, sy + Math.sin(a + .05) * len); x.fill();
      }
      x.restore();
    }
    // atmosfera (anel azul do planeta), cresce com a subida
    if (p > .02) {
      const g = x.createRadialGradient(cx, cy, R * .96, cx, cy, R * 1.22);
      g.addColorStop(0, `rgba(95,184,232,${.55 * p})`); g.addColorStop(.35, `rgba(95,184,232,${.18 * p})`); g.addColorStop(1, 'rgba(95,184,232,0)');
      x.fillStyle = g; x.beginPath(); x.arc(cx, cy, R * 1.22, 0, TAU); x.fill();
    }
    // mar / planeta
    x.save();
    x.beginPath(); x.arc(cx, cy, R, 0, TAU); x.clip();
    let g = x.createLinearGradient(0, topo, 0, Math.min(H, cy + R));
    g.addColorStop(0, mixc('#1d5a6e', '#174a66', p)); g.addColorStop(.08, mixc('#0e3448', '#0b2638', p)); g.addColorStop(.5, mixc('#071d2b', '#0b2638', p)); g.addColorStop(1, '#03101a');
    x.fillStyle = g; x.fillRect(0, topo - 2, W, H - topo + 2);
    if (p > .05) {  // luz e sombra de esfera (igual ao globo real)
      const g2 = x.createRadialGradient(cx - R * .35, cy - R * .4, R * .1, cx, cy, R);
      g2.addColorStop(0, `rgba(31,69,96,${.65 * p})`); g2.addColorStop(.7, 'rgba(6,20,31,0)'); g2.addColorStop(1, `rgba(2,8,14,${.55 * p})`);
      x.fillStyle = g2; x.fillRect(cx - R, cy - R, 2 * R, 2 * R);
    }
    ondas(t, p, R, cx, topo);
    x.restore();
    // linha do horizonte acesa
    x.save(); x.globalCompositeOperation = 'lighter';
    x.strokeStyle = `rgba(181,220,60,${(.35 + .25 * p) * fadeIn})`; x.lineWidth = 1.2 + p * 1.2;
    x.beginPath(); x.arc(cx, cy, R, Math.PI * 1.02, Math.PI * 1.98); x.stroke();
    x.restore();
    // navio: entra pela esquerda e desacelera; na subida encolhe junto com o mundo
    const k = Math.pow(R / R0, .55), vis = 1 - seg(t, 5.9, 6.6);
    const nx0 = lerp(-L * 1.05, W * .30, eo(seg(t, .1, 4.6)));
    const ang = (nx0 + L * .5 - W / 2) / R0;               // posição angular no planeta
    const pxN = cx + Math.sin(ang) * R, pyN = cy - Math.cos(ang) * R;
    const esc = k, vel = (1 - seg(t, 3.2, 4.6)) * 1 + .25;
    if (vis > .01) {
      const balanco = Math.sin(t * 1.6) * .012 + ang, sobe = Math.sin(t * 2.1) * 1.4 * esc;
      // reflexo (fatias onduladas)
      x.save(); x.globalAlpha = saida * vis * .22;
      const sw = nav.c.width * esc, sh = nav.c.height * esc, wly = nav.wl * esc;
      for (let i = 0; i < 26; i++) {
        const fy = i / 26, srcY = nav.wl - fy * nav.wl, off = Math.sin(t * 5 + i * .9) * 3 * esc * (1 + fy * 2);
        x.drawImage(nav.c, 0, srcY, nav.c.width, nav.wl / 26 + 1, pxN - sw / 2 + off, pyN + sobe + fy * wly, sw, wly / 26 + 1);
      }
      x.restore();
      // esteira (espuma) atrás da popa e onda de proa
      espuma.push(...Array.from({length: 3}, () => ({x: pxN - sw / 2 + nav.popa[0] * esc + (Math.random() - .5) * 8 * esc, y: pyN + sobe + (Math.random() - .2) * 4 * esc,
        vx: -(30 + Math.random() * 40) * esc * vel, vy: (Math.random() - .5) * 10 * esc, r: (2 + Math.random() * 3) * esc, v: 1.4 + Math.random() * .8, a: 0})));
      if (vel > .4) espuma.push({x: pxN - sw / 2 + nav.proa[0] * esc, y: pyN + sobe, vx: -12 * esc, vy: (Math.random() - .5) * 6 * esc, r: 2.5 * esc, v: .9, a: 0});
      x.save(); x.translate(pxN, pyN + sobe); x.rotate(balanco); x.globalAlpha = saida * vis;
      x.drawImage(nav.c, -sw / 2, -wly, sw, sh);
      // luzes de navegação piscando
      const pisca = (Math.sin(t * 9) > .4) ? 1 : .25;
      ponto(x, -sw / 2 + (nav.pad + 9 * nav.u) * esc, -wly + (nav.wl - 9 * nav.u - 33 * nav.u) * esc, 2.4 * esc + 1, `rgba(255,255,255,${pisca})`);
      ponto(x, -sw / 2 + nav.proa[0] * esc - 3 * esc, -wly + (nav.wl - 12 * nav.u) * esc, 2 * esc + 1, `rgba(120,255,150,${.8})`);
      x.restore();
      // fumaça da chaminé
      if (rnd() < .7) fumaca.push({x: pxN - sw / 2 + nav.funil[0] * esc, y: pyN + sobe - wly + nav.funil[1] * esc, vx: -(14 + Math.random() * 10) * esc, vy: -(12 + Math.random() * 8) * esc, r: 3 * esc, v: 2.2, a: 0});
    }
    particulas(espuma, dt, (q, al) => { x.fillStyle = `rgba(225,245,255,${(al * .55 * saida).toFixed(3)})`; x.beginPath(); x.arc(q.x, q.y, q.r, 0, TAU); x.fill(); }, .9);
    particulas(fumaca, dt, (q, al) => { x.fillStyle = `rgba(150,170,180,${(al * .16 * saida).toFixed(3)})`; x.beginPath(); x.arc(q.x, q.y, q.r, 0, TAU); x.fill(); }, 2.4);
    // cais em primeiro plano com o caminhão (26/11/2026, pedido do usuário: "uma pequena parte de transporte rodoviário");
    // na subida da câmera o cais desce e sai pela parte de baixo
    const desce = eio(seg(t, 5.0, 6.2)) * H * .35, alCais = (1 - seg(t, 5.4, 6.2)) * fadeIn * saida;
    if (alCais > .01) {
      const topoC = H * .885 + desce, piso = topoC + (H * .115) * .66;
      let gc = x.createLinearGradient(0, topoC, 0, H * 1.0 + desce);
      gc.addColorStop(0, `rgba(24,42,52,${alCais})`); gc.addColorStop(1, `rgba(4,10,15,${alCais})`);
      x.fillStyle = gc; x.fillRect(0, topoC, W, H * .115 + 2);
      x.fillStyle = `rgba(226,255,122,${.10 * alCais})`; x.fillRect(0, topoC - 7, W, 7);   // brilho da borda
      x.fillStyle = `rgba(181,220,60,${.55 * alCais})`; x.fillRect(0, topoC, W, 1.6);     // borda do cais
      for (let xx = 40; xx < W; xx += 170) {                                               // cabeços com luz
        x.fillStyle = `rgba(10,20,26,${alCais})`; x.fillRect(xx, topoC - 6, 7, 8);
        ponto(x, xx + 3.5, topoC - 7, 1.6, `rgba(226,255,122,${.7 * alCais})`);
      }
      x.fillStyle = `rgba(215,228,234,${.22 * alCais})`;                                   // faixa da via
      for (let xx = 0; xx < W; xx += 70) x.fillRect(xx, piso + 7, 34, 2);
      const tt = seg(t, .4, 5.6);
      if (tt > 0 && tt < 1) {
        // devagar e em velocidade constante, de ponta a ponta da pista (pedidos do usuário: dar para ler o texto e ir até o fim)
        const txp = lerp(W + T * .6, -T * .6, tt), sx = txp - T / 2 - 2, sy = piso - cam.chao + Math.sin(t * 13) * .5;
        x.save(); x.globalAlpha = alCais;
        const sg = x.createRadialGradient(txp, piso + 2, 0, txp, piso + 2, T * .55);           // sombra no chão
        sg.addColorStop(0, 'rgba(0,0,0,.55)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
        x.fillStyle = sg; x.save(); x.translate(txp, piso + 2); x.scale(1, .09); x.beginPath(); x.arc(0, 0, T * .55, 0, TAU); x.fill(); x.restore();
        const fx = sx + 2 + cam.farol[0], fy = sy + cam.farol[1];                              // facho do farol
        x.save(); x.globalCompositeOperation = 'lighter';
        const fg = x.createLinearGradient(fx, fy, fx - T * .9, fy);
        fg.addColorStop(0, 'rgba(255,250,215,.42)'); fg.addColorStop(1, 'rgba(255,250,215,0)');
        x.fillStyle = fg; x.beginPath(); x.moveTo(fx, fy - 1.5); x.lineTo(fx - T * .9, fy - T * .07); x.lineTo(fx - T * .9, fy + T * .11); x.lineTo(fx, fy + 1.5); x.fill();
        x.restore();
        ponto(x, fx, fy, 2.6, 'rgba(255,250,220,1)');
        x.drawImage(cam.c, sx, sy);
        const giro = -(txp / cam.r);                                  // rodas girando pela distância
        for (const [wx, wy] of cam.rodas) roda(x, sx + 2 + wx, sy + wy, cam.r, giro);
        ponto(x, sx + 2 + 98 * cam.w, sy + 29.8 * cam.w, 2, 'rgba(255,90,80,.9)');            // lanterna traseira
        x.restore();
      }
    }
    // avião: cruza da direita para a esquerda por cima do navio, com rastro de condensação
    // 26/11/2026 (pedido do usuário): mais devagar (~3,8 s, velocidade constante) e inclinado pela trajetória: ele sobe
    // em subida suave, com o nariz apontando para onde vai
    const ta = seg(t, .55, 4.35);
    if (ta > 0 && ta < 1) {
      const pos = e => [lerp(W + P * .7, -P * 1.1, e), H * (.27 - .15 * e - .025 * Math.sin(e * Math.PI))];
      const [axp, ayp] = pos(ta), [bx, by] = pos(Math.min(1, ta + .01));
      const rol = inclina(axp, ayp, bx, by);
      const m = rodaPonto(av.motor[0] - av.c.width / 2, av.motor[1] - av.c.height / 2, rol);
      rastro.push({x: axp + m[0] + 10 * Math.cos(rol), y: ayp + m[1] + 10 * Math.sin(rol), a: 0});
      x.save(); x.translate(axp, ayp); x.rotate(rol); x.globalAlpha = saida;
      x.drawImage(av.c, -av.c.width / 2, -av.c.height / 2);
      const strobe = (t * 1.3) % 1 < .08 ? 1 : 0;
      ponto(x, -av.c.width / 2 + av.ponta[0], -av.c.height / 2 + av.ponta[1], 3, 'rgba(255,80,80,.95)');
      ponto(x, -av.c.width / 2 + av.ponta2[0], -av.c.height / 2 + av.ponta2[1], 2.4, 'rgba(90,255,140,.9)');
      if (strobe) ponto(x, -av.c.width / 2 + av.cauda[0], -av.c.height / 2 + av.cauda[1], 7, 'rgba(255,255,255,1)');
      x.restore();
    }
    // rastro de condensação: alarga e se dissolve
    for (const q of rastro) q.a += dt;
    while (rastro.length && rastro[0].a > 3.2) rastro.shift();
    if (rastro.length > 2) {
      x.save(); x.lineCap = 'round';
      for (let i = 1; i < rastro.length; i++) {
        const a = rastro[i], b = rastro[i - 1], vida = 1 - a.a / 3.2;
        x.strokeStyle = `rgba(235,246,255,${(vida * .42 * saida * (1 - p)).toFixed(3)})`; x.lineWidth = 1.2 + a.a * 4.2;
        x.beginPath(); x.moveTo(b.x, b.y + b.a * 4); x.lineTo(a.x, a.y + a.a * 4); x.stroke();
      }
      x.restore();
    }
    // texto (entra e sai antes da subida)
    const tx = seg(t, 1.2, 1.9) * (1 - seg(t, 3.9, 4.5));
    if (tx > 0) {
      x.save(); x.globalAlpha = tx * saida; x.textAlign = 'center';
      x.fillStyle = LIME; x.font = `700 ${Math.round(cl(W * .009, 10, 13))}px Inter, Segoe UI, sans-serif`;
      espacado(x, 'LOGÍSTICA INTERNACIONAL', W / 2, H * .3, 3.2);
      x.fillStyle = '#f1f7fa'; x.font = `300 ${Math.round(cl(W * .034, 26, 54))}px Inter, Segoe UI, sans-serif`;
      x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 18;
      x.fillText('Inteligência Logística', W / 2, H * .3 + cl(W * .04, 34, 62));  // texto técnico (pedido do usuário)
      x.restore();
    }
    // vinheta e entrada do preto
    x.globalAlpha = 1;
    const vg = x.createRadialGradient(W / 2, H * .55, Math.min(W, H) * .35, W / 2, H * .55, Math.max(W, H) * .75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(1,6,10,${.55 * saida})`);
    x.fillStyle = vg; x.fillRect(0, 0, W, H);
    if (fadeIn < 1) { x.fillStyle = `rgba(1,6,10,${1 - fadeIn})`; x.fillRect(0, 0, W, H); }
    x.globalAlpha = 1;
  }

  // ondas em perspectiva com o caminho de luz do sol (só enquanto o mar ainda é "chão")
  function ondas(t, p, R, cx, topo) {
    const al = 1 - seg(p, 0, .55); if (al <= 0) return;
    const linhas = 30, passo = Math.max(6, W / 190);
    for (let j = 0; j < linhas; j++) {
      const z = (j + 1) / linhas, y0 = topo + (H - topo) * Math.pow(z, 1.75);
      const amp = .5 + 6.5 * Math.pow(z, 1.6), lam = 26 + 280 * z, vel = .6 + 1.4 * z;
      x.strokeStyle = `rgba(120,200,232,${((.035 + .16 * z) * al).toFixed(3)})`; x.lineWidth = .6 + 1.3 * z;
      x.beginPath();
      for (let xx = -10; xx <= W + 10; xx += passo) {
        const curva = (xx - cx) * (xx - cx) / (2 * R) * (1 - z * .6);
        const y = y0 + curva + Math.sin(xx / lam + t * vel + j * 1.7) * amp + Math.sin(xx / (lam * .37) - t * vel * 1.6 + j) * amp * .35;
        if (xx === -10) x.moveTo(xx, y); else x.lineTo(xx, y);
      }
      x.stroke();
      // reflexo do sol: traços que cintilam sob o sol
      const larg = 12 + 210 * z * z, sx = sol[0] + (W / 2 - sol[0]) * z * .15;
      for (let k = 0; k < 4 + j / 3; k++) {
        const ox = (Math.sin(k * 12.9898 + j * 78.233) * 43758.5453) % 1, dx = (ox - .5) * 2 * larg;
        const cint = .5 + .5 * Math.sin(t * 7 + k * 3 + j * 1.3);
        x.fillStyle = `rgba(226,255,170,${(cint * (.25 + .5 * (1 - Math.abs(dx) / larg)) * al * (1 - z * .35)).toFixed(3)})`;
        x.fillRect(sx + dx, y0 + Math.sin(t * 2 + k) * amp * .5, 4 + 16 * z * cint, .8 + 1.6 * z);
      }
    }
  }
  function particulas(arr, dt, draw, vidaMax) {
    for (let i = arr.length - 1; i >= 0; i--) {
      const q = arr[i]; q.a += dt; if (q.a > q.v) { arr.splice(i, 1); continue; }
      q.x += q.vx * dt; q.y += q.vy * dt; q.r += dt * 6; q.vx *= .985;
      q.r = Math.max(.2, q.r);
      const al = Math.sin(Math.PI * q.a / q.v); draw(q, al);
    }
    if (arr.length > 700) arr.splice(0, arr.length - 700);
  }
  atual.raf = requestAnimationFrame(frame);
  return cv;
}
function ponto(x, px, py, r, cor) {
  const g = x.createRadialGradient(px, py, 0, px, py, r * 3);
  g.addColorStop(0, cor); g.addColorStop(.3, cor.replace(/[\d.]+\)$/, m => (parseFloat(m) * .35).toFixed(2) + ')')); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.save(); x.globalCompositeOperation = 'lighter'; x.fillStyle = g; x.beginPath(); x.arc(px, py, r * 3, 0, TAU); x.fill(); x.restore();
}
// ângulo do avião (nariz para a esquerda) pela direção em que ele anda: subindo = nariz para cima
function inclina(ax, ay, bx, by) {
  let a = Math.atan2(by - ay, bx - ax) - Math.PI;
  while (a < -Math.PI) a += TAU;
  while (a > Math.PI) a -= TAU;
  return cl(a, -.35, .35);
}
const rodaPonto = (px, py, a) => [px * Math.cos(a) - py * Math.sin(a), px * Math.sin(a) + py * Math.cos(a)];
function espacado(x, txt, cx, y, esp) {
  const w = [...txt].reduce((a, ch) => a + x.measureText(ch).width + esp, -esp);
  let px = cx - w / 2; x.textAlign = 'left';
  for (const ch of txt) { x.fillText(ch, px, y); px += x.measureText(ch).width + esp; }
  x.textAlign = 'center';
}
function mixc(a, b, t) {
  const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16);
  const c = s => Math.round(((A >> s) & 255) + (((B >> s) & 255) - ((A >> s) & 255)) * t);
  return `rgb(${c(16)},${c(8)},${c(0)})`;
}
function parar() { if (atual) atual.fim(); }

/* ------------------------------------------------------------------ passagem ao lado do globo (filtro de modal)
   Pedido do usuário (26/11/2026): ao escolher Marítimo ou Aéreo, o MESMO navio ou avião da abertura cruza o quadro ao lado
   do mundo, de passagem (~4 s), sem mexer na câmera nem no globo. Navio embaixo, numa faixa de mar que acende e se apaga;
   avião em cima, com rastro de condensação. Não bloqueia cliques (pointer-events: none). */
let passa = null;
function passagem(card, modal, opt = {}) {
  pararPassagem();
  if (reduz() || !card) return;
  const aereo = modal === 'Aéreo';
  const cv = document.createElement('canvas');
  cv.className = 'gl-cena-passa';
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:3;pointer-events:none;display:block';
  const stage = card.querySelector('.gl-stage');
  if (stage && stage.nextSibling) card.insertBefore(cv, stage.nextSibling); else card.appendChild(cv);
  const dpr = Math.min(1.6, window.devicePixelRatio || 1), W = card.clientWidth, H = card.clientHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  const x = cv.getContext('2d'); x.scale(dpr, dpr);
  const DUR = aereo ? 5.6 : 5.2;
  const L = cl(W * .2, 200, 330), nav = aereo ? null : navioLado(L);
  const P = cl(W * .11, 120, 190), av = aereo ? aviaoLado(P) : null;
  const mar = H * .80;                       // faixa de mar embaixo do globo (acima da faixa das últimas pastas)
  const espuma = [], fumaca = [], rastro = [];
  let t0 = performance.now(), ultimo = t0, acabou = false, raf = 0;
  const fim = () => { if (acabou) return; acabou = true; cancelAnimationFrame(raf); cv.remove(); passa = null; };
  passa = {fim};
  function frame(now) {
    if (acabou) return;
    if (!card.isConnected || document.hidden || card.offsetParent === null) { fim(); return; }
    const t = Math.max(0, (now - t0) / 1000), dt = cl((now - ultimo) / 1000, 0, .05); ultimo = Math.max(ultimo, now);
    if (t > DUR) { fim(); return; }
    x.clearRect(0, 0, W, H);
    const luz = seg(t, 0, .5) * (1 - seg(t, DUR - .7, DUR));
    if (aereo) {
      // contorna a Terra pela borda (pedidos do usuário: "sobrevoar a circunferência da terra" e "depois ir reto para a
      // esquerda, sem descer na circunferência esquerda"): sobe pela direita acompanhando a curva até o topo, onde já está
      // nivelado, e segue reto para a esquerda até sair do quadro; nariz sempre na direção do voo
      const gcx = opt.cx != null ? opt.cx : W / 2, gcy = opt.cy != null ? opt.cy : H / 2, rv = (opt.raio || H * .36) * 1.1 + P * .18;
      const a0 = -.42, arco = rv * (Math.PI / 2 - a0), reta = gcx + P * 1.2, tot = arco + reta;
      const pos = e => {
        const s = e * tot;
        if (s <= arco) { const a = a0 + s / rv; return [gcx + Math.cos(a) * rv, gcy - Math.sin(a) * rv]; }
        return [gcx - (s - arco), gcy - rv];
      };
      const e = seg(t, 0, DUR - .3), [axp, ayp] = pos(e), [bx, by] = pos(Math.min(1, e + .004));
      const rol = Math.atan2(by - ayp, bx - axp) - Math.PI;
      const m = rodaPonto(av.motor[0] - av.c.width / 2, av.motor[1] - av.c.height / 2, rol);
      if (e < .98) rastro.push({x: axp + m[0] + 10 * Math.cos(rol), y: ayp + m[1] + 10 * Math.sin(rol), a: 0});
      for (const q of rastro) q.a += dt;
      while (rastro.length && rastro[0].a > 2.6) rastro.shift();
      x.save(); x.lineCap = 'round';
      for (let i = 1; i < rastro.length; i++) {
        const a = rastro[i], b = rastro[i - 1], vida = 1 - a.a / 2.6;
        x.strokeStyle = `rgba(235,246,255,${(vida * .42 * luz).toFixed(3)})`; x.lineWidth = 1 + a.a * 4;
        x.beginPath(); x.moveTo(b.x, b.y + b.a * 3); x.lineTo(a.x, a.y + a.a * 3); x.stroke();
      }
      x.restore();
      const hg = x.createRadialGradient(axp, ayp, 0, axp, ayp, P * .8);
      hg.addColorStop(0, `rgba(244,183,64,${.16 * luz})`); hg.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = hg; x.beginPath(); x.arc(axp, ayp, P * .8, 0, TAU); x.fill();
      x.save(); x.translate(axp, ayp); x.rotate(rol); x.globalAlpha = luz;
      x.drawImage(av.c, -av.c.width / 2, -av.c.height / 2);
      ponto(x, -av.c.width / 2 + av.ponta[0], -av.c.height / 2 + av.ponta[1], 2.6, 'rgba(255,80,80,.95)');
      if ((t * 1.3) % 1 < .08) ponto(x, -av.c.width / 2 + av.cauda[0], -av.c.height / 2 + av.cauda[1], 6, 'rgba(255,255,255,1)');
      x.restore();
    } else {
      // faixa de mar: brilho suave e ondas que acendem e se apagam
      const g = x.createLinearGradient(0, mar - 30, 0, mar + 34);
      g.addColorStop(0, 'rgba(76,201,240,0)'); g.addColorStop(.45, `rgba(76,201,240,${.10 * luz})`); g.addColorStop(1, 'rgba(76,201,240,0)');
      x.fillStyle = g; x.fillRect(0, mar - 30, W, 64);
      for (let j = 0; j < 7; j++) {
        const y0 = mar + 2 + j * 4.2, amp = .8 + j * .5, lam = 30 + j * 18;
        x.strokeStyle = `rgba(150,225,250,${((.05 + j * .025) * luz).toFixed(3)})`; x.lineWidth = .7 + j * .15;
        x.beginPath();
        for (let xx = 0; xx <= W; xx += 8) { const y = y0 + Math.sin(xx / lam + t * (1 + j * .3) + j) * amp; if (xx === 0) x.moveTo(xx, y); else x.lineTo(xx, y); }
        x.stroke();
      }
      const e = eo(seg(t, 0, DUR - .4)), nx = lerp(-L * .6, W + L * .6, e), sobe = Math.sin(t * 2.1) * 1.5;
      const sw = nav.c.width, wl = nav.wl;
      espuma.push(...Array.from({length: 2}, () => ({x: nx - sw / 2 + nav.popa[0] + (Math.random() - .5) * 6, y: mar + sobe + (Math.random() - .2) * 3,
        vx: -(25 + Math.random() * 30), vy: (Math.random() - .5) * 8, r: 1.5 + Math.random() * 2.5, v: 1.2 + Math.random() * .6, a: 0})));
      if (Math.random() < .6) fumaca.push({x: nx - sw / 2 + nav.funil[0], y: mar + sobe - wl + nav.funil[1], vx: -12, vy: -10, r: 2.5, v: 1.8, a: 0});
      x.save(); x.globalAlpha = luz * .2;  // reflexo
      for (let i = 0; i < 18; i++) {
        const fy = i / 18, off = Math.sin(t * 5 + i * .9) * 2.5 * (1 + fy * 2);
        x.drawImage(nav.c, 0, wl - fy * wl, sw, wl / 18 + 1, nx - sw / 2 + off, mar + sobe + fy * wl, sw, wl / 18 + 1);
      }
      x.restore();
      x.save(); x.translate(nx, mar + sobe); x.rotate(Math.sin(t * 1.6) * .012); x.globalAlpha = luz;
      x.drawImage(nav.c, -sw / 2, -wl);
      x.restore();
      for (const [arr, cor, k] of [[espuma, '225,245,255', .55], [fumaca, '150,170,180', .16]]) {
        for (let i = arr.length - 1; i >= 0; i--) {
          const q = arr[i]; q.a += dt; if (q.a > q.v) { arr.splice(i, 1); continue; }
          q.x += q.vx * dt; q.y += q.vy * dt; q.r = Math.max(.2, q.r + dt * 5);
          x.fillStyle = `rgba(${cor},${(Math.sin(Math.PI * q.a / q.v) * k * luz).toFixed(3)})`; x.beginPath(); x.arc(q.x, q.y, q.r, 0, TAU); x.fill();
        }
      }
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
}
function pararPassagem() { if (passa) passa.fim(); }
return {abertura, parar, passagem, pararPassagem, raioNaTela};
})();