'use strict';
// Microfone: gravação, ditado e Speaking.
// As gravações ficam na memória e somem ao sair do exercício, salvo se a pessoa tocar em "Guardar".

const MAX_FALA = 60, MIN_FALA = 30, MAX_REPETIR = 20; // segundos
const PODE_GRAVAR = !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
const relogio = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const sessaoAudio = tipo => { try { if (navigator.audioSession) navigator.audioSession.type = tipo; } catch (e) { } };

/* ---------- Gravação ---------- */
let G = { estado: 'parado' }; // parado | pedindo | gravando | pronto
let tocando = null;
function soltarMicrofone(g) {
  clearInterval(g.timer);
  g.stream?.getTracks().forEach(t => t.stop());
  g.stream = null; sessaoAudio('auto');
}
function pararSom() { if (tocando) { tocando.onended = null; tocando.pause(); tocando = null; } document.querySelectorAll('audio').forEach(a => a.pause()); }
function descartar() { // apaga a gravação atual e desliga o microfone
  const g = G; G = { estado: 'parado' };
  g.cancelada = true;
  if (g.rec && g.rec.state !== 'inactive') g.rec.stop();
  soltarMicrofone(g); pararSom();
  if (g.url) URL.revokeObjectURL(g.url);
}
async function gravar(max) {
  if (!PODE_GRAVAR) return avisar('Este aparelho não permite gravar pelo app.');
  descartar(); pararDitado(); calar();
  const g = G = { estado: 'pedindo', seg: 0 };
  desenhar();
  try {
    sessaoAudio('play-and-record');
    g.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (g.cancelada) return soltarMicrofone(g);
    const tipo = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(t => MediaRecorder.isTypeSupported(t));
    g.rec = new MediaRecorder(g.stream, tipo ? { mimeType: tipo } : undefined);
    const pedacos = [];
    g.rec.ondataavailable = e => { if (e.data.size) pedacos.push(e.data); };
    g.rec.onstop = () => {
      soltarMicrofone(g);
      if (g.cancelada) return;
      g.seg = Math.min(max, (Date.now() - g.inicio) / 1000);
      g.blob = new Blob(pedacos, { type: g.rec.mimeType || tipo || 'audio/mp4' });
      if (!g.blob.size) { G = { estado: 'parado' }; desenhar(); return avisar('A gravação ficou vazia. Tente de novo.'); }
      g.url = URL.createObjectURL(g.blob); g.estado = 'pronto';
      if (tela === 'falar') contarFala();
      desenhar();
    };
    g.rec.start(); g.inicio = Date.now(); g.estado = 'gravando';
    g.timer = setInterval(() => {
      const s = (Date.now() - g.inicio) / 1000, t = document.querySelector('#tempo');
      if (t) t.textContent = relogio(Math.min(s, max));
      if (s >= max) pararGravacao();
    }, 250);
    desenhar();
  } catch (e) {
    soltarMicrofone(g);
    if (g.cancelada) return;
    G = { estado: 'parado' }; desenhar();
    avisar(e.name === 'NotAllowedError' ? 'Microfone não autorizado. Se quiser gravar, permita o acesso ao microfone nos Ajustes do iPhone.'
      : e.name === 'NotFoundError' ? 'Nenhum microfone encontrado.' : 'Não consegui usar o microfone. Feche outros apps que o usam e tente de novo.');
  }
}
function pararGravacao() { if (G.rec && G.rec.state !== 'inactive') { clearInterval(G.timer); G.rec.stop(); } }
function tocarMinha(depois) {
  if (!G.url) return;
  calar(); pararSom();
  const a = tocando = new Audio(G.url);
  a.onended = () => { if (tocando === a) tocando = null; if (depois) depois(); };
  a.play().catch(() => avisar('Não consegui tocar a gravação. Toque de novo.'));
}

/* ---------- Gravações guardadas (banco interno do navegador, só no aparelho) ---------- */
function banco(modo, fazer) {
  return new Promise((ok, erro) => {
    const r = indexedDB.open('treino-ingles-gravacoes', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('g', { keyPath: 'id', autoIncrement: true });
    r.onerror = () => erro(r.error);
    r.onsuccess = () => {
      const db = r.result, tx = db.transaction('g', modo), q = fazer(tx.objectStore('g'));
      tx.oncomplete = () => { db.close(); ok(q.result); };
      tx.onerror = tx.onabort = () => { db.close(); erro(tx.error); };
    };
  });
}
async function guardar() {
  const g = G; if (!g.blob || g.guardada) return;
  const titulo = tela === 'falar' ? falas()[S.fala].pergunta : textoOuvir();
  g.guardada = true;
  try { const som = await g.blob.arrayBuffer(); await banco('readwrite', s => s.add({ titulo, dia: hoje(), tipo: g.blob.type, som })); avisar('Gravação guardada. Ela está na tela Falar.'); }
  catch (e) { g.guardada = false; avisar('Não consegui guardar a gravação.'); }
  if (G === g) desenhar();
}
let urlsGuardadas = [];
function soltarGuardadas() { urlsGuardadas.forEach(u => URL.revokeObjectURL(u)); urlsGuardadas = []; }
async function listarGuardadas() {
  let l = []; try { l = await banco('readonly', s => s.getAll()); } catch (e) { }
  const el = document.querySelector('#guardadas'); if (!el) return;
  soltarGuardadas();
  el.innerHTML = !l.length ? '' : `<h2>Gravações guardadas</h2>${l.reverse().map(x => {
    const u = URL.createObjectURL(new Blob([x.som], { type: x.tipo })); urlsGuardadas.push(u);
    return `<div class="gravacao"><p lang="en">${esc(x.titulo)}</p><p class="exemplo">${esc(x.dia.split('-').reverse().join('/'))}</p><audio controls preload="metadata" src="${u}"></audio><button class="sec" data-a="apagarGravacao" data-id="${x.id}">Apagar</button></div>`;
  }).join('')}`;
}

/* ---------- Ditado ---------- */
const Reconhecimento = window.SpeechRecognition || window.webkitSpeechRecognition;
let ditadoFora = !Reconhecimento, D = null, explicando = false;
const DICA_TECLADO = 'Para ditar, toque no microfone do teclado, com o teclado em inglês.';
function pararDitado() { const d = D; D = null; if (d) { clearTimeout(d.espera); try { d.r.abort(); } catch (e) { } } }
const campoDitado = () => document.querySelector('#resp, #texto');
function ditar() {
  if (D) { try { D.r.stop(); } catch (e) { pararDitado(); } return desenhar(); }
  if (!S.ajustes.ditado) { explicando = true; return desenhar(); }
  explicando = false; calar(); descartar();
  const campo = campoDitado(); if (!campo) return;
  const antes = campo.id === 'texto' && campo.value.trim() ? campo.value.trimEnd() + ' ' : '';
  let ouviu = false;
  const desistir = msg => { if (D !== d) return; pararDitado(); ditadoFora = true; desenhar(); avisar(msg); };
  const d = D = {};
  try {
    const r = d.r = new Reconhecimento();
    r.lang = 'en-GB'; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
    r.onstart = r.onaudiostart = () => clearTimeout(d.espera);
    r.onresult = e => {
      if (D !== d) return; clearTimeout(d.espera);
      const t = [...e.results].map(x => x[0].transcript.trim()).filter(Boolean).join(' '), c = campoDitado();
      if (!t || !c) return;
      ouviu = true; c.value = antes + t; c.dispatchEvent(new Event('input', { bubbles: true }));
    };
    r.onerror = e => {
      if (D !== d || e.error === 'aborted') return;
      if (e.error === 'no-speech') return;
      if (e.error === 'network') { pararDitado(); desenhar(); return avisar('O ditado precisa de internet. Digite a resposta ou tente mais tarde.'); }
      desistir('O ditado do app não está disponível aqui. ' + DICA_TECLADO);
    };
    r.onend = () => { if (D !== d) return; clearTimeout(d.espera); D = null; desenhar(); avisar(ouviu ? 'Confira o texto antes de continuar.' : 'Não ouvi nada. Toque em Ditar e fale de novo.'); };
    // No iPhone o reconhecimento às vezes não responde: nesse caso, indica o teclado.
    d.espera = setTimeout(() => desistir('O ditado do app não respondeu. ' + DICA_TECLADO), 8000);
    r.start(); desenhar();
  } catch (e) { desistir('O ditado do app não está disponível aqui. ' + DICA_TECLADO); }
}
const botaoDitar = () => S.ajustes.silencio || ditadoFora || explicando ? '' : `<button class="sec ${D ? 'gravando' : ''}" data-a="ditar">${D ? 'Parar ditado' : 'Ditar'}</button>`;
function notaDitado() {
  if (S.ajustes.silencio) return '';
  if (ditadoFora) return `<p class="dica">${DICA_TECLADO}</p>`;
  return explicando ? '<div class="explica"><p>O ditado pode enviar sua voz aos servidores da Apple para transformar em texto e pode exigir internet. Este app não guarda esse áudio.</p><button class="sec" data-a="aceitarDitado">Entendi, ditar</button></div>' : '';
}

/* ---------- Repetir em voz alta ---------- */
let repetindo = false;
function folhaRepetir(texto) {
  const e = G.estado;
  return `<h2>Repetir em voz alta</h2><p class="frase" lang="en">${esc(texto)}</p>
    ${e === 'gravando' ? `<p class="gravandoAgora"><span role="timer" aria-live="off" id="tempo">0:00</span> gravando</p><button class="pri vermelho" data-a="parar">Parar</button>`
      : e === 'pedindo' ? '<p>Aguardando o microfone…</p>'
      : e === 'pronto' ? `<button class="pri" data-a="comparar">Comparar: minha voz e o modelo</button>
          <div class="dupla"><button class="sec" data-a="minha">Só a minha</button><button class="sec" data-a="ouvir">Só o modelo</button></div>
          <div class="dupla"><button class="sec" data-a="gravarFrase">Gravar de novo</button>${botaoGuardar()}</div>`
      : '<div class="dupla"><button class="sec" data-a="ouvir">Ouvir</button><button class="sec" data-a="lento">Devagar</button></div><button class="pri" data-a="gravarFrase">Gravar minha voz</button>'}
    <div class="dupla"><button class="sec" data-a="fecharRepetir">Voltar</button></div>`;
}
const botaoGuardar = () => `<button class="sec" data-a="guardar" ${G.guardada ? 'disabled' : ''}>${G.guardada ? 'Guardada' : 'Guardar'}</button>`;

/* ---------- Speaking ---------- */
const falas = () => EX.filter(x => x.tipo === 'falar');
let contadas = new Set();
function contarFala() { const k = hoje() + falas()[S.fala].id; if (G.seg >= 10 && !contadas.has(k)) { contadas.add(k); S.dias[hoje()] = (S.dias[hoje()] || 0) + 1; } }
let falaTexto = false; // responder com texto, para corrigir no Claude
function telaFalar() {
  const l = falas(), e = G.estado;
  if (!l.length) return por('<h1>Falar</h1>', '<p>Não há perguntas de Speaking.</p>');
  if (S.fala >= l.length) S.fala = 0;
  const x = l[S.fala], s = Math.floor(G.seg || 0);
  if (falaTexto) return telaFalarTexto(x, l.length);
  por(`<div class="meta"><span>Speaking</span><span>${S.fala + 1} de ${l.length}</span></div>
    ${x.instrucao ? `<p class="instrucao">${en(x.instrucao)}</p>` : ''}<p class="pergunta" lang="en">${esc(x.pergunta)}</p>`,
    `<p class="tempo" role="timer" aria-live="off" id="tempo">${relogio(e === 'pronto' ? s : 0)}</p>
    <p class="dica centro">${e === 'pronto' ? (s < MIN_FALA ? `Você falou ${s} segundos. Tente chegar a ${MIN_FALA}.` : 'Ouça e veja o que você diria diferente. O app não dá nota de pronúncia.')
      : e === 'pedindo' ? 'Aguardando o microfone…' : `Fale de ${MIN_FALA} a ${MAX_FALA} segundos. A gravação para sozinha em 1 minuto.`}</p>
    ${e === 'pronto' ? `<audio controls src="${G.url}"></audio>` : ''}
    <div class="pilha">${!PODE_GRAVAR ? '<p class="dica">Este aparelho não permite gravar pelo app. Você pode responder em voz alta sem gravar.</p>'
      : e === 'gravando' ? '<button class="pri vermelho" data-a="parar">Parar</button>'
      : e === 'pronto' ? `<div class="dupla"><button class="sec" data-a="gravarFala">Gravar de novo</button>${botaoGuardar()}</div>${G.guardada ? '' : '<p class="dica centro">Se você não guardar, ela é apagada ao sair desta pergunta.</p>'}`
      : `<button class="pri" data-a="gravarFala" ${e === 'pedindo' ? 'disabled' : ''}>Gravar resposta</button>`}
      ${e === 'gravando' || e === 'pedindo' ? '' : `${VOZ ? '<button class="sec" data-a="ouvir">Ouvir a pergunta</button>' : ''}<button class="sec" data-a="falarTexto">Responder com texto e corrigir</button><div class="dupla"><button class="sec" data-a="falaAnt">Anterior</button><button class="sec" data-a="falaSeg">Seguinte</button></div>`}</div>
    <div class="bloco" id="guardadas"></div>`);
  if (e !== 'gravando' && e !== 'pedindo') listarGuardadas();
}
function telaFalarTexto(x, total) {
  por(`<div class="meta"><span>Speaking com texto</span><span>${S.fala + 1} de ${total}</span></div>
    ${x.instrucao ? `<p class="instrucao">${en(x.instrucao)}</p>` : ''}<p class="pergunta" lang="en">${esc(x.pergunta)}</p>`,
    `<textarea id="texto" lang="en" autocorrect="off" spellcheck="false" aria-label="Sua resposta" placeholder="Dite ou escreva em inglês">${esc(S.textos[x.id])}</textarea>
    <p class="dica" style="margin-top:10px">Confira o que o ditado entendeu antes de corrigir. Para continuar a resposta, dite de novo.</p>
    <div class="pilha">${botaoDitar()}${notaDitado()}
      <button class="pri" data-a="corrigirNoClaude">Corrigir no Claude</button><p class="dica centro">Envia a pergunta e o seu texto para o Claude. Exige internet.</p>
      <div class="dupla"><button class="sec" data-a="falaAnt">Anterior</button><button class="sec" data-a="falaSeg">Seguinte</button></div>
      <button class="sec" data-a="falarGravar">Voltar para a gravação</button></div>`);
}
function mudarFala(d) { largarVoz(); const n = falas().length; S.fala = (S.fala + d + n) % n; desenhar(); document.querySelector('#rolo').scrollTop = 0; }

// Chamado sempre que se sai de um exercício ou de uma tela
function largarVoz() { calar(); pararDitado(); descartar(); soltarGuardadas(); repetindo = false; explicando = false; }

const ACOES_VOZ = {
  ditar, guardar, parar: pararGravacao,
  aceitarDitado() { S.ajustes.ditado = true; ditar(); },
  repetir() { calar(); repetindo = true; desenhar(); },
  fecharRepetir() { largarVoz(); desenhar(); },
  gravarFrase() { gravar(MAX_REPETIR); },
  gravarFala() { gravar(MAX_FALA); },
  minha() { tocarMinha(); },
  comparar() { tocarMinha(() => falar(textoOuvir())); },
  falarTexto() { largarVoz(); falaTexto = true; desenhar(); document.querySelector('#rolo').scrollTop = 0; },
  falarGravar() { largarVoz(); falaTexto = false; desenhar(); document.querySelector('#rolo').scrollTop = 0; },
  falaAnt() { mudarFala(-1); }, falaSeg() { mudarFala(1); },
  async apagarGravacao(b) { if (!confirm('Apagar esta gravação?')) return; try { await banco('readwrite', s => s.delete(+b.dataset.id)); } catch (e) { avisar('Não consegui apagar.'); } listarGuardadas(); }
};
// Saiu do app no meio da gravação: para, desliga o microfone e mantém o que já foi gravado.
document.addEventListener('visibilitychange', () => { if (document.hidden) { pararSom(); pararDitadoAoSair(); pararGravacao(); } });
function pararDitadoAoSair() { if (D) { pararDitado(); desenhar(); } }
