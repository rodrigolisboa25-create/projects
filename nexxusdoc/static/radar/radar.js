/* Radar de Importação Brasil · boletim semanal de Inteligência Logística (30/11/2026, pedido do usuário a partir do boletim do
   ChatGPT): botão "Radar semanal" na Visão geral (à esquerda de Matriz documental) e quadro em tela cheia com o boletim da
   edição escolhida. Dados gravados pelo fluxo "NexxusDoc - Boletim semanal" do n8n (toda segunda às 8h) em
   nexxusdoc_boletim_semanal.json; o app só lê (/api/radar). Números e gráficos vêm do pacote calculado pelo sistema; o texto
   vem do agente, só com notícias coletadas (cada uma com link para o portal original). Interativo aqui: simuladores (LCL,
   demurrage, câmbio), previsão do tempo animada, 10 notícias com estrelas e filtro por tema, matriz de riscos. */
window.nexusRadar = (() => {
const S = {lista: [], atual: null, cache: {}, el: null, filtro: '', visto: ''};
const E = s => (window.esc ? esc(s == null ? '' : String(s)) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]));
const nf = (v, c = 0) => v == null || isNaN(v) ? '-' : (+v).toLocaleString('pt-BR', {minimumFractionDigits: c, maximumFractionDigits: c});
const br = s => s ? `${s.slice(8, 10)}/${s.slice(5, 7)}` : '-';
const brA = s => s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '-';
const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MES3 = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
const extenso = s => `${+s.slice(8, 10)} de ${MES[+s.slice(5, 7) - 1]} de ${s.slice(0, 4)}`;
const animOn = () => !window.nexusAnim || window.nexusAnim.enabled();
const RISCO = {alto: ['Risco alto', 'alto'], medio: ['Risco médio', 'medio'], baixo: ['Risco baixo', 'baixo']};
const NIV = {alto: 'Alto', medio: 'Médio', baixo: 'Baixo'};
const FONTE_PT = {'The Loadstar': 'portal britânico de notícias de logística', 'gCaptain': 'portal norte-americano de notícias marítimas',
  'Splash247': 'portal asiático de notícias marítimas', 'Hellenic Shipping News': 'portal grego de notícias de navegação', 'SAP News': 'notícias oficiais da SAP',
  'Portos e Navios': 'portal brasileiro de notícias portuárias', 'Porto de Santos (APS)': 'Autoridade Portuária de Santos',
  'MDIC': 'Ministério do Desenvolvimento, Indústria, Comércio e Serviços', 'Receita Federal': 'Receita Federal do Brasil', 'Siscomex': 'Portal Siscomex'};
const tipoPtax = m => !m.ultimo.tipo || /fecha/i.test(m.ultimo.tipo) ? 'Fechamento' : `Boletim (${String(m.ultimo.tipo).toLowerCase()})`;
const fonteNome = f => FONTE_PT[f] ? `${f} (${FONTE_PT[f]})` : f;
const ICO = {
  jornal: '<svg viewBox="0 0 24 24"><path d="M4 5h13v14H6a2 2 0 0 1-2-2z"/><path d="M17 8h3v9a2 2 0 0 1-2 2"/><path d="M7 8h7M7 11h7M7 14h4"/></svg>',
  ext: '<svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 13v6H5V6h6"/></svg>',
  copia: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>',
  navio: '<svg viewBox="0 0 24 24"><path d="M3 15h18l-2.4 4H5.4z"/><path d="M6 15V10h5v5M11 15V7h5v8"/></svg>',
  chuva: '<svg viewBox="0 0 24 24"><path d="M7 15a4 4 0 1 1 1-7.9A5 5 0 0 1 18 8a3.5 3.5 0 0 1 0 7z"/><path d="M8 18l-1 2M12 18l-1 2M16 18l-1 2"/></svg>',
};

async function lista() { const r = await api('/api/radar'); S.lista = r.edicoes || []; if (r.atual) S.cache[r.atual.id] = r.atual; return r; }
async function edicao(id) { if (!S.cache[id]) S.cache[id] = await api('/api/radar/' + encodeURIComponent(id)); return S.cache[id]; }
const vistoKey = () => `nexus.radar.visto.${(window.state && state.user && state.user.email) || ''}`;
// botão da Visão geral: selo "NOVA EDIÇÃO" até a pessoa abrir a edição mais recente
async function botao() {
  const b = document.getElementById('radar-open'); if (!b) return;
  try { const r = await lista(); const ult = S.lista[0];
    let visto = ''; try { visto = localStorage.getItem(vistoKey()) || ''; } catch (e) { /* sem armazenamento */ }
    b.classList.toggle('novo', !!ult && ult.id !== visto);
    const ed = b.querySelector('.rad-ed'); if (ed) ed.textContent = ult ? `Edição ${String(ult.edicao).padStart(2, '0')} · ${br(ult.data)}` : 'Primeira edição na segunda, 8h';
  } catch (e) { /* o botão continua: ao clicar mostra o erro */ }
}

async function abrir(id) {
  fechar();
  const box = document.createElement('div'); box.id = 'radar'; box.className = 'rad-back'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Radar de Importação Brasil');
  box.innerHTML = '<div class="rad-modal"><div class="rad-carrega">Carregando o Radar…</div></div>';
  document.body.appendChild(box); S.el = box;
  document.addEventListener('keydown', esc_, true);
  box.addEventListener('mousedown', e => { if (e.target === box) fechar(); });
  try {
    if (!S.lista.length || !id) await lista();
    if (!S.lista.length) { box.querySelector('.rad-modal').innerHTML = `${topo(null)}<div class="rad-vazio"><b>A primeira edição sai na segunda-feira, às 8h.</b>O fluxo "NexxusDoc - Boletim semanal" do n8n monta o boletim e envia por e-mail; ele aparece aqui sozinho.</div>`; ligar(); return; }
    const d = await edicao(id || S.lista[0].id); S.atual = d;
    try { if (d.id === S.lista[0].id) localStorage.setItem(vistoKey(), d.id); } catch (e) { /* sem armazenamento */ }
    document.getElementById('radar-open')?.classList.remove('novo');
    desenha(d);
  } catch (e) { box.querySelector('.rad-modal').innerHTML = `${topo(null)}<div class="rad-vazio"><b>Não foi possível abrir o Radar.</b>${E(e.message)}</div>`; ligar(); }
}
function fechar() { if (S.el) { S.el.remove(); S.el = null; } document.removeEventListener('keydown', esc_, true); }
function esc_(e) { if (e.key === 'Escape') { e.preventDefault(); fechar(); } }

function topo(d) {
  const ed = d ? String(d.edicao).padStart(2, '0') : '--';
  const por = d ? Object.fromEntries((d.pacote.noticias || []).map(n => [n.id, n])) : {};
  const top = d ? ((d.boletim.destaques || []).map(id => por[id]).filter(Boolean)) : [];
  const manchetes = d ? (top.length ? top : (d.pacote.noticias || []).slice(0, 10)).map(n => `<span><i></i>${E(tituloPt(d, n))}</span>`).join('') : '';
  // números do dia (câmbio, frete, clima, embarques) × notícias e análise da semana
  const quando = s => { const t = new Date(s); return isNaN(t) ? '' : `${t.toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit'})} às ${t.toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'})}`; };
  const atu = d ? `<div class="rad-atu"><span><i class="dia"></i>Câmbio, frete, clima e embarques: atualizados em ${quando(d.diario ? d.diario.em : d.gerado_em) || brA(d.data)} <b>(todo dia)</b></span>
      <span><i></i>Notícias e análise: edição de ${brA(d.data)} <b>(toda segunda, 8h)</b></span></div>` : '';
  return `<header class="rad-top"><div class="rad-tit"><span class="rad-kick">${ICO.jornal}NexxusDoc · Inteligência Logística</span>
      <h2>Radar de Importação Brasil</h2>
      <p>${d ? `Edição ${ed} · ${extenso(d.data)} · Período analisado: ${br(d.periodo.de)} a ${brA(d.periodo.ate)}` : 'Boletim semanal de logística de importação'}</p>${atu}</div>
    <div class="rad-acts">${S.lista.length ? `<label class="rad-sel"><small>Edição</small><select id="rad-ed">${S.lista.map(x => `<option value="${E(x.id)}"${d && x.id === d.id ? ' selected' : ''}>Edição ${String(x.edicao).padStart(2, '0')} · ${brA(x.data)}</option>`).join('')}</select></label>` : ''}
      <button type="button" class="rad-x" aria-label="Fechar">×</button></div></header>
    ${manchetes ? `<div class="rad-ticker"><b>Manchetes</b><div class="rad-tk-win"><div class="rad-tk-run">${manchetes}${manchetes}</div></div></div>` : ''}`;
}
const tituloPt = (d, n) => ((d.boletim.noticias_pt || {})[n.id] || {}).titulo || n.titulo;
const resumoPt = (d, n) => ((d.boletim.noticias_pt || {})[n.id] || {}).resumo || '';

/* ------------------------------------------------------------------ gráficos (SVG próprio, animados) */
function linha(serie, opt = {}) {  // linha com área em gradiente e pontos com valor
  if (!serie || serie.length < 2) return '';
  const W = opt.w || 620, H = opt.h || 210, pl = 46, pr = 16, pt = 24, pb = 30;
  const v = serie.map(s => s.v), mn = Math.min(...v), mx = Math.max(...v), pad = (mx - mn) * .18 || .05, lo = mn - pad, hi = mx + pad;
  const X = i => pl + i * (W - pl - pr) / (serie.length - 1), Y = x => pt + (hi - x) / (hi - lo) * (H - pt - pb);
  const d = serie.map((s, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(s.v).toFixed(1)}`).join(' ');
  const area = `${d} L${X(serie.length - 1).toFixed(1)},${H - pb} L${pl},${H - pb} Z`;
  const ticks = [lo + (hi - lo) * .15, (lo + hi) / 2, hi - (hi - lo) * .15];
  return `<svg class="rad-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${E(opt.rotulo || '')}"><defs><linearGradient id="radArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b5dc3c" stop-opacity=".45"/><stop offset="1" stop-color="#b5dc3c" stop-opacity="0"/></linearGradient></defs>
    ${ticks.map(t => `<line x1="${pl}" x2="${W - pr}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}" class="rad-grade"/><text x="${pl - 8}" y="${(Y(t) + 4).toFixed(1)}" class="rad-eixo" text-anchor="end">${nf(t, opt.casas || 2)}</text>`).join('')}
    <path d="${area}" fill="url(#radArea)" class="rad-area"/><path d="${d}" class="rad-linha" pathLength="1"/>
    ${serie.map((s, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(s.v).toFixed(1)}" r="${i === serie.length - 1 ? 6 : 3.5}" class="rad-pt${i === serie.length - 1 ? ' ult' : ''}"/>
      <text x="${X(i).toFixed(1)}" y="${(Y(s.v) - 11).toFixed(1)}" text-anchor="middle" class="rad-val${i === serie.length - 1 ? ' ult' : ''}">${nf(s.v, opt.casas || 3)}</text>
      <text x="${X(i).toFixed(1)}" y="${H - 9}" text-anchor="middle" class="rad-eixo">${E(s.r)}</text>`).join('')}</svg>`;
}
function barrasH(itens, opt = {}) {
  const max = Math.max(...itens.map(i => i.valor || 0)) || 1;
  return `<div class="rad-bars">${itens.map((i, k) => `<div class="rad-bar"><div class="rad-bar-h"><span>${E(i.rotulo)}</span><b>${E(i.txt)}</b></div>
    <div class="rad-bar-t"><i style="--w:${Math.max(2, (i.valor || 0) / max * 100)}%;--c:${i.cor || '#b5dc3c'};--d:${k * 90}ms"></i></div>${i.sub ? `<small>${E(i.sub)}</small>` : ''}</div>`).join('')}</div>`;
}
function rosca(partes) {
  const tot = partes.reduce((a, p) => a + p.v, 0) || 1, R = 52, C = 2 * Math.PI * R; let ac = 0;
  return `<svg class="rad-rosca" viewBox="0 0 140 140">${partes.map(p => { const f = p.v / tot, s = `<circle cx="70" cy="70" r="${R}" stroke="${p.cor}" stroke-dasharray="${(f * C).toFixed(1)} ${C.toFixed(1)}" stroke-dashoffset="${(-ac * C).toFixed(1)}"/>`; ac += f; return s; }).join('')}
    <text x="70" y="66" text-anchor="middle" class="rad-rosca-n">${nf(tot)}</text><text x="70" y="84" text-anchor="middle" class="rad-rosca-s">processos 12 m</text></svg>`;
}

/* ------------------------------------------------------------------ blocos */
function kpis(d) {
  const i = d.pacote.indicadores, dl = i.dolar, eu = i.euro, w = i.drewry || {}, emb = d.pacote.embarques;
  const spark = s => { if (!s || s.length < 2) return ''; const v = s.map(x => x.venda), mn = Math.min(...v), mx = Math.max(...v), W = 120, H = 34;
    return `<svg class="rad-spark" viewBox="0 0 ${W} ${H}"><path d="${v.map((x, k) => `${k ? 'L' : 'M'}${(k * W / (v.length - 1)).toFixed(1)},${(H - 3 - (x - mn) / ((mx - mn) || 1) * (H - 6)).toFixed(1)}`).join(' ')}"/></svg>`; };
  const card = (rot, val, varp, sub, extra = '', cls = '') => `<div class="rad-kpi ${cls}"><small>${E(rot)}</small><b data-cont="${E(val)}">${E(val)}</b>
    ${varp != null ? `<em class="${varp < 0 ? 'desce' : varp > 0 ? 'sobe' : ''}">${varp < 0 ? '▼' : varp > 0 ? '▲' : '■'} ${nf(Math.abs(varp), 2)}% na semana</em>` : ''}<span>${sub}</span>${extra}</div>`;
  return `<div class="rad-kpis">${card('Dólar PTAX · venda', dl ? 'R$ ' + nf(dl.ultimo.venda, 4) : '-', dl ? dl.var : null, dl ? `${tipoPtax(dl)} de ${br(dl.ultimo.data)} · Banco Central` : '', dl ? spark(dl.serie) : '')}
    ${card('Drewry WCI · global', w.valor ? 'US$ ' + nf(w.valor) : '-', w.var, `Por contêiner de 40 pés · ${br(w.data)}`, '', 'frete')}
    ${card('Euro PTAX · venda', eu ? 'R$ ' + nf(eu.ultimo.venda, 4) : '-', eu ? eu.var : null, eu ? `${tipoPtax(eu)} de ${br(eu.ultimo.data)}` : '')}
    ${card('Nossos navios a chegar', `${emb.navios.length} navios`, null, `${emb.navios.reduce((a, n) => a + n.processos, 0)} processos em 14 dias · ${emb.em_transito} em trânsito`, '', 'navios')}</div>`;
}
function graficoDo(d, a) {
  const p = d.pacote, w = p.indicadores.drewry || {};
  if (a.grafico === 'cambio' && p.indicadores.dolar) return `<div class="rad-graf"><h5>Dólar PTAX (venda) nos últimos dias úteis</h5>${linha(p.indicadores.dolar.serie.slice(-8).map(s => ({v: s.venda, r: br(s.data)})), {rotulo: 'Dólar PTAX', casas: 3})}<small>Fonte oficial: Banco Central do Brasil (PTAX de fechamento).</small></div>`;
  if (a.grafico === 'frete' && p.armadores.length) {
    const cores = ['#b5dc3c', '#4cc9f0', '#f4b740', '#9aa8b0'];
    return `<div class="rad-graf rad-arm"><h5>Nossos armadores: processos marítimos nos últimos 12 meses</h5><div class="rad-arm-g">${rosca(p.armadores.map((x, i) => ({v: x.processos_12m, cor: cores[i] || '#9aa8b0'})))}
      ${barrasH(p.armadores.map((x, i) => ({rotulo: x.nome, valor: x.processos_12m, txt: `${nf(x.processos_12m)} processos`, cor: cores[i] || '#9aa8b0', sub: `${x.em_transito} em trânsito · ${x.chegando_14d} chegando em 14 dias · ${x.navios} navios`})))}</div>
      ${p.armadores.map(x => { const ns = p.noticias.filter(n => (n.armadores || []).includes(x.nome)).slice(0, 3); return ns.length ? `<div class="rad-arm-n"><b>${E(x.nome)} na semana</b>${ns.map(n => `<a href="${E(n.link)}" target="_blank" rel="noopener">${E(tituloPt(d, n))} <small>${E(fonteNome(n.fonte))} · ${br(n.data)}</small></a>`).join('')}</div>` : ''; }).join('')}
      <small>Armadores pelo FUP da PGL. Referência de mercado: Drewry WCI US$ ${nf(w.valor)} por contêiner de 40 pés em ${brA(w.data)} (não é tarifa do Brasil).</small></div>`;
  }
  if (a.grafico === 'demurrage') return demurrage(d);
  if (a.grafico === 'embarques') return '';  // a lista de navios fica só na seção 3 (antes aparecia duas vezes)
  if (a.grafico === 'clima') return '';
  return '';
}
function analise(d) {
  return d.boletim.analise.map(a => {
    const fs = (d.boletim.fontes || []).filter(f => a.fontes.includes(f.id));
    return `<article class="rad-bloco r-${a.risco}"><div class="rad-bloco-h"><span class="rad-chip ${a.risco}">${(RISCO[a.risco] || RISCO.baixo)[0]}</span><small>${E(a.categoria)}</small></div>
      <h4>${E(a.id)}. ${E(a.titulo)}</h4><p>${E(a.texto)}</p>
      ${a.impactos.length ? `<div class="rad-imp"><b>Impactos operacionais</b><ul>${a.impactos.map(x => `<li>${E(x)}</li>`).join('')}</ul></div>` : ''}
      ${a.acao ? `<div class="rad-acao"><b>Ação recomendada</b>${E(a.acao)}</div>` : ''}
      ${graficoDo(d, a)}
      ${fs.length ? `<div class="rad-fontes"><b>Leia na fonte</b>${fs.map(f => `<div class="rad-fonte"><div><a href="${E(f.link)}" target="_blank" rel="noopener">${E(f.titulo)}</a>${f.resumo ? `<p>${E(f.resumo)}</p>` : ''}<small>${E(fonteNome(f.fonte))} · ${brA(f.data)}${f.natureza === 'Oficial' ? ' · fonte oficial' : ''}</small></div>
        <a class="rad-portal" href="${E(f.link)}" target="_blank" rel="noopener">${ICO.ext}Abrir no portal</a></div>`).join('')}</div>` : ''}</article>`;
  }).join('');
}
function navios(d, max = 14) {
  const ns = d.pacote.embarques.navios; if (!ns.length) return '<p class="rad-mute">Nenhum navio com chegada prevista em 14 dias no FUP da PGL.</p>';
  return `<div class="rad-graf"><h5>Navios com chegada prevista em Santos × previsão no porto</h5><div class="rad-nav">${ns.slice(0, max).map(n => `<div class="rad-nav-i ${n.clima ? n.clima.nivel : 'sem'}">
    <span class="rad-nav-d"><b>${n.eta.slice(8, 10)}</b>${MES3[+n.eta.slice(5, 7) - 1]}</span><div><b>${ICO.navio}${E(n.navio)}</b><small>${E(n.agente)} · ${n.processos} processo(s)${n.conteineres ? ` · ${n.conteineres} cntr` : ''} · ${E(n.unidades.join(', '))}</small></div>
    <span class="rad-nav-c">${n.clima ? `<span class="rad-chip ${n.clima.nivel}">${NIV[n.clima.nivel]}</span><small>onda ${nf(n.clima.onda, 1)} m · rajada ${nf(n.clima.rajada)} km/h</small>` : '<small>fora da previsão</small>'}</span></div>`).join('')}</div></div>`;
}
function demurrage(d) {
  const dm = d.pacote.embarques.demurrage; if (!dm.total) return '';
  return `<div class="rad-graf"><h5>Contêineres chegados e ainda sem entrega</h5>${barrasH(Object.entries(dm.faixas).map(([k, v]) => ({rotulo: `${k} desde a chegada`, valor: v, txt: `${v} processo(s)`, cor: k.startsWith('mais') ? '#e5534b' : k.startsWith('11') ? '#f4b740' : '#7fb069'})))}
    <table class="rad-tab"><thead><tr><th>Processo</th><th>Navio</th><th>Chegada</th><th>Dias</th><th>Situação</th></tr></thead><tbody>${dm.lista.slice(0, 8).map(x => `<tr><td>${E(x.processo)}</td><td>${E(x.navio)}</td><td>${brA(x.chegada)}</td><td class="n"><b>${x.dias}</b></td><td>${E(x.status)}</td></tr>`).join('')}</tbody></table>
    <small>Pelo FUP da PGL. Confirme o free time de cada contrato (o comum é 14 dias).</small></div>`;
}
/* Previsão do tempo (pedido do usuário: mais direta e bonita, com animação de chuva, vento e sol). Ícones desenhados aqui
   (SVG próprio), escolhidos pelo código do tempo da Open-Meteo (WMO); animam só com a preferência de animações ligada. */
const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const semana = s => SEM[new Date(s + 'T12:00:00').getDay()];
function tempoDe(cod, chuva) {
  if (cod >= 95) return ['tempestade', 'Tempestade'];
  if ((cod >= 61 && cod <= 67) || (cod >= 80 && cod <= 82) || chuva >= 10) return ['chuva', 'Chuva'];
  if (cod >= 51 && cod <= 57) return ['garoa', 'Garoa'];
  if (cod === 45 || cod === 48) return ['nevoa', 'Névoa'];
  if (cod === 3 || (cod >= 71 && cod <= 86)) return ['nuvem', 'Nublado'];
  if (cod === 2) return ['parcial', 'Sol entre nuvens'];
  return ['sol', 'Sol'];
}
const NUVEM = (cor, borda, dx = 0, dy = 0) => `<path class="wi-nuvem" transform="translate(${dx} ${dy})" d="M19 46a9 9 0 0 1-1.2-17.9A13 13 0 0 1 43 25.5 10.2 10.2 0 0 1 45.5 46z" fill="${cor}" stroke="${borda}" stroke-width="1.6" stroke-linejoin="round"/>`;
const SOL = (cx, cy, r) => `<g class="wi-sol"><g class="wi-raios" style="transform-origin:${cx}px ${cy}px">${[0, 45, 90, 135, 180, 225, 270, 315].map(g => { const a = g * Math.PI / 180;
  return `<line x1="${(cx + Math.cos(a) * (r + 4)).toFixed(1)}" y1="${(cy + Math.sin(a) * (r + 4)).toFixed(1)}" x2="${(cx + Math.cos(a) * (r + 9)).toFixed(1)}" y2="${(cy + Math.sin(a) * (r + 9)).toFixed(1)}"/>`; }).join('')}</g>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#wiSolG)"/></g>`;
const GOTAS = (n, longa) => Array.from({length: n}, (_, i) => `<line class="wi-gota" style="animation-delay:${(i * .27).toFixed(2)}s" x1="${22 + i * 7}" y1="49" x2="${20 + i * 7}" y2="${longa ? 57 : 53}"/>`).join('');
function icone(tipo, vento) {
  const defs = '<defs><radialGradient id="wiSolG" cx=".4" cy=".35"><stop offset="0" stop-color="#FFE38A"/><stop offset="1" stop-color="#F5A623"/></radialGradient></defs>';
  let g = '';
  if (tipo === 'sol') g = SOL(32, 32, 11);
  else if (tipo === 'parcial') g = SOL(24, 22, 8) + NUVEM('#fff', '#AFBCC4', 4, 4);
  else if (tipo === 'nuvem') g = NUVEM('#E4EAEE', '#9AAAB4', 0, 2);
  else if (tipo === 'nevoa') g = NUVEM('#EEF2F4', '#B5C1C8', 0, -4) + '<g class="wi-nevoa"><line x1="14" y1="50" x2="50" y2="50"/><line x1="20" y1="56" x2="46" y2="56"/></g>';
  else if (tipo === 'garoa') g = `<g class="wi-chuva leve">${GOTAS(3, false)}</g>` + NUVEM('#E1E8EC', '#93A4AE', 0, -2);
  else if (tipo === 'chuva') g = `<g class="wi-chuva">${GOTAS(4, true)}</g>` + NUVEM('#C9D4DB', '#7D909C', 0, -2);
  else g = `<g class="wi-chuva">${GOTAS(4, true)}</g>` + NUVEM('#9FAEB8', '#5F7380', 0, -4) + '<path class="wi-raio" d="M33 38l-6 11h6l-3 9 9-13h-6l3-7z"/>';
  const v = vento ? '<g class="wi-vento"><path d="M6 20h16a4 4 0 1 0-4-4"/><path d="M4 27h22"/></g>' : '';
  return `<svg class="wi" viewBox="0 0 64 64" aria-hidden="true">${defs}${g}${v}</svg>`;
}
const ONDA = '<svg class="wi wi-mar" viewBox="0 0 64 64" aria-hidden="true"><g class="wi-ondas"><path d="M-8 30q6-7 12 0t12 0 12 0 12 0 12 0 12 0 12 0 12 0 12 0"/><path d="M-20 44q6-7 12 0t12 0 12 0 12 0 12 0 12 0 12 0 12 0 12 0 12 0"/></g></svg>';
function clima(d) {
  const c = d.pacote.clima, b = d.boletim, emb = d.pacote.embarques;
  const dias = (c.mar[0] || {dias: []}).dias.map(x => x.data);
  const tdias0 = (c.terra[0] || {dias: []}).dias.map(x => x.data);
  // terra: um quadro por dia em cada ponto do trajeto (ícone, chuva, chance, vento forte)
  const terraNova = `<div class="rad-prev" style="--n:${tdias0.length}"><div class="rad-prev-l cab"><span></span>${tdias0.map(x => `<span><b>${semana(x)}</b>${br(x)}</span>`).join('')}</div>
    ${c.terra.map(t => `<div class="rad-prev-l"><span class="rad-prev-p">${E(t.ponto)}</span>${tdias0.map(x => { const z = t.dias.find(q => q.data === x) || {}, [tp, nome] = tempoDe(z.cod, z.chuva || 0), forte = (z.rajada || 0) >= 45;
      return `<div class="rad-dia n${z.nivel || 0}" title="${E(`${t.ponto} · ${semana(x)} ${br(x)}: ${nome}, ${nf(z.chuva, 1)} mm${z.prob != null ? `, chance ${z.prob}%` : ''}, rajada ${nf(z.rajada)} km/h`)}">${icone(tp, forte)}
        <b>${z.chuva >= .5 ? `${nf(z.chuva, 0)} mm` : 'seco'}</b><small>${z.prob != null && z.chuva >= .5 ? `${z.prob}%` : '&nbsp;'}${forte ? ` · ${nf(z.rajada)} km/h` : ''}</small></div>`; }).join('')}</div>`).join('')}</div>`;
  // mar: o pior dos 8 dias em cada ponto da rota, do porto de origem até a barra de Santos
  const rota = `<div class="rad-rota">${c.mar.map(m => { const pior = m.dias.reduce((a, z) => (z.nivel || 0) > (a.nivel || 0) || ((z.nivel || 0) === (a.nivel || 0) && (z.onda || 0) > (a.onda || 0)) ? z : a, m.dias[0] || {}), nv = pior.nivel || 0;
    return `<div class="rad-rp n${nv}" title="${E(`${m.ponto}: pior previsão em ${br(pior.data)}, onda ${nf(pior.onda, 1)} m e rajada ${nf(pior.rajada)} km/h`)}">${ONDA}<div><b>${E(m.ponto)}</b>
      <span>onda ${nf(pior.onda, 1)} m · rajada ${nf(pior.rajada)} km/h</span><small>${nv ? `${NIV[nv === 2 ? 'alto' : 'medio']} em ${semana(pior.data)} ${br(pior.data)}` : 'mar tranquilo na semana'}</small></div></div>`; }).join('')}</div>`;
  const calor = `<div class="rad-calor"><table><thead><tr><th>Ponto da rota</th>${dias.map(x => `<th>${br(x)}</th>`).join('')}</tr></thead><tbody>${c.mar.map(m => `<tr><td>${E(m.ponto)}</td>${dias.map(x => { const z = m.dias.find(q => q.data === x) || {};
    return `<td class="n${z.nivel || 0}" title="${E(`${m.ponto} · ${br(x)}: onda ${nf(z.onda, 1)} m, rajada ${nf(z.rajada)} km/h`)}">${z.onda != null ? nf(z.onda, 1) : '-'}<small>${z.rajada != null ? nf(z.rajada) : ''}</small></td>`; }).join('')}</tr>`).join('')}</tbody></table>
    <small>Cada célula: onda máxima (m) e rajada máxima (km/h). ${E(c.criterios)}</small></div>`;
  const ent = emb.entregas.length ? `<table class="rad-tab"><thead><tr><th>Transportadora</th><th>Entregas (7 dias)</th><th>Pior chuva no trajeto</th></tr></thead><tbody>${emb.entregas.map(t => `<tr><td><b>${E(t.transportadora)}</b></td><td>${t.entregas} · ${t.datas.map(br).join(', ')}</td><td>${t.chuva ? `<span class="rad-chip ${t.chuva.nivel}">${NIV[t.chuva.nivel]}</span> ${nf(t.chuva.mm, 0)} mm em ${E(t.chuva.ponto)} (${br(t.chuva.data)})` : '-'}</td></tr>`).join('')}</tbody></table>` : '';
  return `${b.clima_alertas.length ? `<div class="rad-alertas">${b.clima_alertas.map(a => `<div>${E(a)}</div>`).join('')}</div>` : ''}
    <div class="rad-graf rad-tempo"><h5>${ICO.chuva}Previsão no porto e no trajeto até os CDs</h5>${terraNova}
      <small>Chuva prevista no dia e a chance de chover. Quadro em amarelo: a partir de 20 mm; em vermelho: a partir de 50 mm. Vento só aparece quando a rajada passa de 45 km/h.</small></div>
    ${ent ? `<div class="rad-graf"><h5>Entregas da semana por transportadora</h5>${ent}</div>` : ''}
    <div class="rad-graf"><h5>${ICO.navio}Mar: rota dos navios até Santos (pior previsão dos próximos 8 dias)</h5>${rota}
      <details class="rad-det"><summary>Ver o mar dia a dia</summary>${calor}</details></div>
    ${navios(d)}`;
}
function matriz(d) {
  const rs = d.boletim.matriz.map((r, i) => ({...r, n: i + 1}));
  const cel = (pr, im) => rs.filter(r => r.prob === pr && r.imp === im);
  const lv = ['baixo', 'medio', 'alto'];
  return `<div class="rad-mat"><div class="rad-mat-g"><span class="rad-mat-y">Impacto</span>${['alto', 'medio', 'baixo'].map(im => `<div class="rad-mat-r"><small>${NIV[im]}</small>${lv.map(pr => `<div class="rad-mat-c s${lv.indexOf(pr) + lv.indexOf(im)}">${cel(pr, im).map(r => `<button type="button" data-mat="${r.n}">${r.n}</button>`).join('')}</div>`).join('')}</div>`).join('')}
      <div class="rad-mat-r eixo"><small></small>${['Baixa', 'Média', 'Alta'].map(x => `<span>${x}</span>`).join('')}</div><span class="rad-mat-x">Probabilidade</span></div>
    <ol class="rad-mat-l">${rs.map(r => `<li data-mat="${r.n}"><span>${r.n}</span>${E(r.risco)}<span class="rad-chip ${r.nivel}">${NIV[r.nivel]}</span></li>`).join('')}</ol></div>`;
}
function agenda(d) {
  return `<div class="rad-agenda">${d.boletim.agenda.map(a => `<div class="rad-ag"><span class="rad-ag-d"><b>${a.data.slice(8, 10)}</b>${MES3[+a.data.slice(5, 7) - 1]}</span><div><b>${E(a.titulo)}</b><p>${E(a.texto)}</p><small>${E(a.tipo)}</small></div></div>`).join('')}</div>`;
}
function simuladores(d) {
  const ptax = (d.pacote.indicadores.dolar || {ultimo: {venda: 5.5}}).ultimo.venda;
  return `<div class="rad-sims">
    <div class="rad-sim" data-sim="lcl"><h5>Simulador de frete LCL</h5><p>Cobrança W/M: o maior entre volume (m³) e peso (t).</p>
      <div class="rad-sim-f"><label>Volume (m³)<input type="number" step="0.1" value="8" data-k="vol"></label><label>Peso bruto (kg)<input type="number" step="10" value="3200" data-k="peso"></label>
      <label>Tarifa (US$ por W/M)<input type="number" step="1" value="45" data-k="tar"></label><label>Taxas adicionais (US$)<input type="number" step="10" value="300" data-k="tax"></label></div>
      <div class="rad-sim-r"></div></div>
    <div class="rad-sim" data-sim="dem"><h5>Simulador de exposição à demurrage</h5><p>Dias além do free time × tarifa diária × contêineres, em reais pela PTAX.</p>
      <div class="rad-sim-f"><label>Contêineres<input type="number" step="1" value="3" data-k="qtd"></label><label>Tarifa diária (US$)<input type="number" step="5" value="150" data-k="tar"></label>
      <label>Free time (dias)<input type="number" step="1" value="14" data-k="free"></label><label>Dias desde a chegada<input type="number" step="1" value="19" data-k="dias"></label></div>
      <div class="rad-sim-r"></div></div>
    <div class="rad-sim" data-sim="cam"><h5>Simulador de variação cambial</h5><p>Diferença entre o câmbio orçado e a PTAX de venda da semana (R$ ${nf(ptax, 4)}).</p>
      <div class="rad-sim-f"><label>Valor da operação (US$)<input type="number" step="1000" value="100000" data-k="usd"></label><label>Câmbio orçado (R$)<input type="number" step="0.01" value="5.90" data-k="orc"></label>
      <label>Câmbio de referência (R$)<input type="number" step="0.0001" value="${ptax.toFixed(4)}" data-k="ref"></label></div>
      <div class="rad-sim-r"></div></div></div><small class="rad-mute">Simulações ilustrativas: não incluem tributos, mínimos tarifários, hedge, spread ou escalonamentos contratuais.</small>`;
}
function calcula(el) {
  const k = {}; el.querySelectorAll('input[data-k]').forEach(i => { k[i.dataset.k] = +i.value || 0; });
  const r = el.querySelector('.rad-sim-r'), brl = v => 'R$ ' + nf(v, 2), usd = v => 'US$ ' + nf(v, 2);
  const ptax = (S.atual && S.atual.pacote.indicadores.dolar || {ultimo: {venda: 5.5}}).ultimo.venda;
  if (el.dataset.sim === 'lcl') { const wm = Math.max(k.vol, k.peso / 1000, 1), base = wm * k.tar;
    r.innerHTML = `<div><small>Unidades tarifáveis</small><b>${nf(wm, 2)} W/M</b></div><div><small>Frete-base</small><b>${usd(base)}</b></div><div class="tot"><small>Custo total estimado</small><b>${usd(base + k.tax)}</b><em>≈ ${brl((base + k.tax) * ptax)} pela PTAX</em></div>`; }
  if (el.dataset.sim === 'dem') { const ex = Math.max(0, k.dias - k.free), v = ex * k.tar * k.qtd;
    r.innerHTML = `<div class="rad-dem"><i style="width:${Math.min(100, k.free / Math.max(k.dias, k.free) * 100)}%"></i><i class="ex" style="width:${Math.min(100, ex / Math.max(k.dias, k.free) * 100)}%"></i></div>
      <div><small>Dias excedentes</small><b>${ex} dia(s)</b></div><div><small>Em dólar</small><b>${usd(v)}</b></div><div class="tot"><small>Custo estimado em reais</small><b>${brl(v * ptax)}</b><em>PTAX de venda R$ ${nf(ptax, 4)}</em></div>`; }
  if (el.dataset.sim === 'cam') { const o = k.usd * k.orc, n = k.usd * k.ref, dif = o - n;
    r.innerHTML = `<div><small>Custo orçado</small><b>${brl(o)}</b></div><div><small>Custo recalculado</small><b>${brl(n)}</b></div><div class="tot ${dif < 0 ? 'neg' : ''}"><small>${dif >= 0 ? 'Economia cambial potencial' : 'Custo adicional'}</small><b>${brl(Math.abs(dif))}</b></div>`; }
}
/* Notícias da semana: só as 10 principais (o agente dá a relevância para a nossa operação), em ordem de estrelas
   (sentimento para a importação do Grupo SBF: 5 = muito positivo, 1 = muito negativo), a de 5 estrelas primeiro. */
const SENT = ['', 'Muito negativo', 'Negativo', 'Neutro', 'Positivo', 'Muito positivo'];
const estrelas = k => `<span class="rad-stars s${k}" title="${k} de 5 estrelas · ${SENT[k]} para a nossa importação">${[1, 2, 3, 4, 5].map(i => `<svg viewBox="0 0 24 24" class="${i <= k ? 'on' : ''}"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"/></svg>`).join('')}<em>${SENT[k]}</em></span>`;
function noticias(d) {
  const pt = d.boletim.noticias_pt || {}, por = Object.fromEntries(d.pacote.noticias.map(n => [n.id, n]));
  const cl = n => pt[n.id] || {estrelas: 3, relevancia: 5};
  let top = (d.boletim.destaques || []).map(id => por[id]).filter(Boolean);
  if (!top.length) top = [...d.pacote.noticias].sort((a, b) => cl(b).relevancia - cl(a).relevancia).slice(0, 10).sort((a, b) => cl(b).estrelas - cl(a).estrelas);
  const temas = [...new Set(top.flatMap(n => n.temas))];
  return `<p class="rad-mute rad-news-i">As 10 notícias mais relevantes para a nossa operação, entre as ${d.pacote.noticias.length} lidas na semana, em ordem de classificação: as estrelas mostram o efeito esperado na nossa importação (5 = muito positivo, 1 = muito negativo).</p>
    <div class="rad-nf"><button type="button" class="on" data-nf="">Todas <small>${top.length}</small></button>${temas.map(t => `<button type="button" data-nf="${E(t)}">${E(t)} <small>${top.filter(n => n.temas.includes(t)).length}</small></button>`).join('')}</div>
    <div class="rad-news">${top.map((n, i) => `<a class="rad-new" href="${E(n.link)}" target="_blank" rel="noopener" data-temas="${E(n.temas.join('|'))}">
      <span class="rad-new-h"><span class="rad-pos">${i + 1}º</span>${estrelas(cl(n).estrelas)}</span>
      <span class="rad-new-f">${E(fonteNome(n.fonte))}${n.oficial ? '<i>oficial</i>' : ''}</span><b>${E(tituloPt(d, n))}</b>${resumoPt(d, n) ? `<p>${E(resumoPt(d, n))}</p>` : ''}
      <span class="rad-new-r"><small>${brA(n.data)} · ${E(n.temas.join(', '))}</small><em>${ICO.ext}Abrir no portal</em></span></a>`).join('')}</div>`;
}
function fontes(d) {
  const p = d.pacote, w = p.indicadores.drewry || {};
  const linhas = [{fonte: 'Banco Central (PTAX)', nat: 'Oficial', tit: 'Cotações de fechamento', link: 'https://www.bcb.gov.br/estabilidadefinanceira/historicocotacoes', data: p.indicadores.dolar ? p.indicadores.dolar.ultimo.data : ''},
    {fonte: 'Drewry WCI', nat: 'Índice de mercado', tit: 'Índice mundial de fretes de contêiner (World Container Index)', link: w.link, data: w.data},
    {fonte: 'Open-Meteo', nat: 'Previsão meteorológica', tit: 'Previsão do tempo e do mar (modelos ECMWF e GFS)', link: 'https://open-meteo.com/', data: d.data},
    {fonte: 'FUP da PGL', nat: 'Dado interno', tit: 'Relatórios de Follow Up', link: '', data: ''},
    ...(d.boletim.fontes || []).map(f => ({fonte: fonteNome(f.fonte), nat: f.natureza, tit: f.titulo, link: f.link, data: f.data}))];
  return `<table class="rad-tab"><thead><tr><th>Fonte</th><th>Natureza</th><th>Publicação</th><th></th></tr></thead><tbody>${linhas.map(f => `<tr><td><b>${E(f.fonte)}</b><small>${E(f.tit)}</small></td><td>${E(f.nat)}</td><td>${f.data ? brA(f.data) : '-'}</td>
    <td class="n">${f.link ? `<a class="rad-portal" href="${E(f.link)}" target="_blank" rel="noopener">${ICO.ext}Abrir no portal</a>` : ''}</td></tr>`).join('')}</tbody></table>`;
}
const sec = (n, t, corpo, id = '') => `<section class="rad-sec"${id ? ` id="${id}"` : ''}><h3><span>${n}</span>${E(t)}</h3>${corpo}</section>`;

function desenha(d) {
  const b = d.boletim, m = S.el.querySelector('.rad-modal');
  m.innerHTML = `${topo(d)}<div class="rad-corpo${animOn() ? ' anima' : ''}">
    ${b.intro ? `<p class="rad-intro">${E(b.intro)}</p>` : ''}
    ${sec('1', 'Resumo executivo', kpis(d))}
    ${sec('2', 'Análise técnica e operacional', analise(d))}
    ${sec('3', 'Clima, rotas e nossos embarques', clima(d))}
    ${sec('4', 'Matriz de riscos operacionais', matriz(d))}
    ${sec('5', 'Agenda estratégica', agenda(d))}
    ${sec('6', 'Simuladores', simuladores(d))}
    ${sec('7', 'Notícias da semana', noticias(d))}
    ${sec('8', 'Fontes e confiabilidade', fontes(d) + (b.limitacoes ? `<p class="rad-lim"><b>Limitações desta edição:</b> ${E(b.limitacoes)}</p>` : ''))}
    ${b.conclusao ? `<div class="rad-conc"><small>Conclusão estratégica</small><p>${E(b.conclusao)}</p></div>` : ''}
    <p class="rad-rod">Câmbio, frete, clima e embarques são atualizados todo dia, às 07h00. Próxima edição de notícias e análise: segunda-feira, às 08h00 (horário de Brasília). Gerado em ${E(new Date(d.gerado_em || d.data).toLocaleString('pt-BR'))}${d.email && (d.email.para || []).length ? ` · e-mail enviado a ${E(d.email.para.length)} destinatário(s)` : ''}.</p></div>`;
  ligar();
  m.querySelectorAll('.rad-sim').forEach(calcula);
  if (animOn()) contadores(m);
}
function contadores(m) {  // números dos cards contando
  m.querySelectorAll('.rad-kpi b[data-cont]').forEach(el => {
    const txt = el.dataset.cont, mt = txt.match(/([\d.]+,?\d*)/); if (!mt) return;
    const alvo = parseFloat(mt[1].replace(/\./g, '').replace(',', '.')), casas = (mt[1].split(',')[1] || '').length, t0 = performance.now();
    const passo = now => { const k = Math.min(1, (now - t0) / 1100), e = 1 - Math.pow(1 - k, 3); el.textContent = txt.replace(mt[1], nf(alvo * e, casas)); if (k < 1) requestAnimationFrame(passo); };
    requestAnimationFrame(passo);
  });
}
function ligar() {
  const m = S.el && S.el.querySelector('.rad-modal'); if (!m) return;
  m.querySelector('.rad-x')?.addEventListener('click', fechar);
  m.querySelector('#rad-ed')?.addEventListener('change', e => abrir(e.target.value));
  m.querySelectorAll('.rad-sim input').forEach(i => i.addEventListener('input', () => calcula(i.closest('.rad-sim'))));
  m.querySelectorAll('[data-nf]').forEach(bt => bt.addEventListener('click', () => {
    m.querySelectorAll('[data-nf]').forEach(x => x.classList.toggle('on', x === bt));
    m.querySelectorAll('.rad-new').forEach(a => { a.hidden = !!bt.dataset.nf && !a.dataset.temas.split('|').includes(bt.dataset.nf); });
  }));
  m.querySelectorAll('[data-mat]').forEach(x => {
    const on = v => m.querySelectorAll(`[data-mat="${x.dataset.mat}"]`).forEach(y => y.classList.toggle('on', v));
    x.addEventListener('mouseenter', () => on(true)); x.addEventListener('mouseleave', () => on(false));
  });
}
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#radar-open')) { e.preventDefault(); abrir(); } });
return {abrir, fechar, botao, _estado: () => S};
})();
