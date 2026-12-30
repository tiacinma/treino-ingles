'use strict';
// Treino de Inglês. Tudo fica no aparelho: não há servidor nem envio de dados.

const CHAVE = 'treino-ingles'; // não mude: é onde o progresso fica salvo
const POR_SESSAO = 5;
const INTERVALOS = [1, 3, 7];  // dias até voltar, após cada acerto
const LIMITE_PROVA = 3;        // intervalo máximo quando há data da prova

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const en = s => esc(s).replace(/“([^”]*)”/g, '<span lang="en">“$1”</span>');
const sortear = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const objeto = o => o && typeof o === 'object' && !Array.isArray(o) ? o : {};

/* ---------- Datas (sempre no fuso do aparelho) ---------- */
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hoje = () => iso(new Date());
const somar = (dia, n) => { const d = new Date(dia + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); };

/* ---------- Exercícios ---------- */
let TEMAS = [], EX = [], POR = {}, PROBLEMAS = [];
function carregar(dados) {
  TEMAS = dados.temas; EX = []; POR = {}; PROBLEMAS = [];
  for (const x of dados.exercicios) {
    const lista = v => Array.isArray(v) && v.length > 0;
    let p = '';
    if (!x.id) p = 'está sem "id"';
    else if (POR[x.id]) p = 'tem "id" repetido';
    else if (!TEMAS.some(t => t.id === x.tema)) p = 'tem um "tema" que não existe';
    else if (x.tipo === 'escolher') { if (!x.pergunta || !x.certa || !lista(x.erradas)) p = 'precisa de "pergunta", "certa" e "erradas"'; }
    else if (x.tipo === 'completar') { if (!String(x.pergunta).includes('___') || !lista(x.respostas)) p = 'precisa de ___ na "pergunta" e de "respostas"'; }
    else if (x.tipo === 'corrigir') { if (!lista(x.trechos) || !x.trechos.includes(x.errado) || !lista(x.respostas)) p = 'precisa de "trechos", "errado" igual a um dos trechos e "respostas"'; }
    else if (x.tipo === 'escrever') { if (!x.pergunta || !lista(x.checklist) || !x.modelo) p = 'precisa de "pergunta", "checklist" e "modelo"'; }
    else if (x.tipo === 'falar') { if (!x.pergunta) p = 'precisa de "pergunta"'; }
    else p = 'tem um "tipo" desconhecido';
    if (p) { PROBLEMAS.push(`${x.id || 'Um exercício'} ${p}`); continue; }
    POR[x.id] = x; EX.push(x);
  }
}
const LIVRES = ['escrever', 'falar']; // fora das sessões de 5
const treinaveis = () => EX.filter(x => !LIVRES.includes(x.tipo));
const escritos = () => EX.filter(x => x.tipo === 'escrever');
const nomeTema = id => TEMAS.find(t => t.id === id)?.nome || '';
const opcoes = x => [x.certa, ...x.erradas]; // a posição 0 é sempre a certa; a tela embaralha

const maiuscula = s => s.replace(/^[a-z]/, c => c.toUpperCase());
// Devolve a frase correta em partes: [antes, resposta, depois]
function partes(x) {
  if (x.tipo === 'corrigir') {
    const i = x.trechos.indexOf(x.errado), fim = x.errado.match(/[.,;?!]$/)?.[0] || '';
    return [x.trechos.slice(0, i).join(' ') + (i ? ' ' : ''), i ? x.respostas[0] : maiuscula(x.respostas[0]), (/[.,;?!]$/.test(x.respostas[0]) ? '' : fim) + ' ' + x.trechos.slice(i + 1).join(' ')];
  }
  const r = x.tipo === 'escolher' ? x.certa : x.respostas[0];
  const m = x.pergunta.match(/“([^”]*___[^”]*)”/);
  const base = m ? m[1] : x.pergunta.includes('___') ? x.pergunta : '___';
  const [a, d] = base.split('___');
  return [a, a ? r : maiuscula(r), d.replace(/^\s*\([^)]*\)/, '')];
}
const frase = x => x.tipo === 'escrever' ? x.modelo : x.tipo === 'falar' ? x.pergunta : partes(x).join('').trim();

const normal = s => String(s).toLowerCase().replace(/[‘’`´]/g, "'").replace(/[“”".,;:!?]/g, '').replace(/\s+/g, ' ').trim();

/* ---------- Estado salvo ---------- */
let S;
// Aceita só links de projeto do Claude e descarta o resto do endereço
const linkProjeto = v => { const m = String(v ?? '').match(/(?:^|[\s/])claude\.ai\/project\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?![0-9a-z-])/i); return m ? 'https://claude.ai/project/' + m[1].toLowerCase() : ''; };
const vazio = () => ({ v: 1, hist: {}, dias: {}, textos: {}, escrita: { i: 0, visto: {}, marcas: {} }, fala: 0, ajustes: { prova: '', silencio: false, ditado: false, projeto: '' }, sessao: null });
function limpar(o) {
  const b = vazio(); o = objeto(o);
  const data = /^\d{4}-\d\d-\d\d$/, n = v => Math.max(0, Math.floor(Number(v)) || 0);
  for (const [k, h] of Object.entries(objeto(o.hist))) if (h && data.test(h.ant) && data.test(h.vence)) b.hist[k] = { e: Math.min(n(h.e), 3), ok: n(h.ok), no: n(h.no), ant: h.ant, vence: h.vence };
  for (const [k, v] of Object.entries(objeto(o.dias))) if (data.test(k)) b.dias[k] = n(v);
  for (const [k, v] of Object.entries(objeto(o.textos))) if (typeof v === 'string') b.textos[k] = v;
  const w = objeto(o.escrita); b.escrita = { i: n(w.i), visto: objeto(w.visto), marcas: objeto(w.marcas) };
  const a = objeto(o.ajustes); b.ajustes = { prova: data.test(a.prova) ? a.prova : '', silencio: a.silencio === true, ditado: a.ditado === true, projeto: linkProjeto(a.projeto) }; b.fala = n(o.fala);
  const s = o.sessao;
  if (s && Array.isArray(s.fila) && s.fila.length && s.fila.every(id => POR[id] && !LIVRES.includes(POR[id].tipo)) && Array.isArray(s.res) && s.i >= 0 && s.i < s.fila.length && s.res.length >= s.i && s.atual) {
    b.sessao = { fila: s.fila, i: n(s.i), n: n(s.n), res: s.res.map(r => r ? 1 : 0), tema: typeof s.tema === 'string' ? s.tema : '', atual: s.atual };
    const x = POR[s.fila[s.i]];
    if (x.tipo === 'escolher' && !(Array.isArray(s.atual.ord) && [...s.atual.ord].sort().join() === opcoes(x).map((_, i) => i).join())) b.sessao.atual = novoAtual(x.id);
  }
  return b;
}
let avisouFalha = false;
function salvar() {
  try { localStorage.setItem(CHAVE, JSON.stringify(S)); }
  catch (e) { if (!avisouFalha) { avisouFalha = true; avisar('Não consegui salvar o progresso neste aparelho.'); } }
}

/* ---------- Repetição espaçada ---------- */
const provaAtiva = () => S.ajustes.prova && S.ajustes.prova >= hoje();
function vence(h) {
  if (!provaAtiva()) return h.vence;
  const lim = somar(h.ant, LIMITE_PROVA);
  return lim < h.vence ? lim : h.vence;
}
const devido = id => !S.hist[id] || vence(S.hist[id]) <= hoje();
function porTema() {
  const t = {};
  for (const x of treinaveis()) {
    const h = S.hist[x.id], a = t[x.tema] ??= { ok: 0, no: 0, total: 0, vistos: 0 };
    a.total++; if (h) { a.ok += h.ok; a.no += h.no; a.vistos++; }
  }
  return t;
}
const taxaErro = a => (a.no + 1) / (a.ok + a.no + 2); // tema sem respostas começa em 50%

function montar(tema) {
  const base = treinaveis().filter(x => !tema || x.tema === tema), t = porTema(), usados = {}, fila = [];
  const tirar = (lista, max, porTemaMax = 2) => {
    const livre = x => !fila.includes(x.id) && (tema || (usados[x.tema] || 0) < porTemaMax);
    lista = lista.filter(livre);
    while (lista.length && max > 0 && fila.length < POR_SESSAO) {
      // Temas com mais erros pesam mais; repetir tema na mesma sessão pesa menos.
      const pesos = lista.map(x => (0.1 + taxaErro(t[x.tema])) / (1 + 4 * (usados[x.tema] || 0)) * (S.hist[x.id]?.e === 0 ? 3 : 1) / Math.sqrt(t[x.tema].total));
      let r = Math.random() * pesos.reduce((a, b) => a + b, 0), i = 0;
      while (i < pesos.length - 1 && (r -= pesos[i]) > 0) i++;
      const x = lista.splice(i, 1)[0];
      fila.push(x.id); usados[x.tema] = (usados[x.tema] || 0) + 1; max--; lista = lista.filter(livre);
    }
  };
  const revisar = base.filter(x => S.hist[x.id] && devido(x.id)), novos = base.filter(x => !S.hist[x.id]);
  tirar(revisar, novos.length ? POR_SESSAO - 1 : POR_SESSAO);
  tirar(novos, POR_SESSAO);
  tirar(revisar, POR_SESSAO);
  tirar(base, POR_SESSAO, POR_SESSAO); // nada vencido: reforço
  return sortear(fila);
}
const novoAtual = id => ({ v: '', sel: -1, feito: false, ok: false, ord: POR[id].tipo === 'escolher' ? sortear(opcoes(POR[id]).map((_, i) => i)) : null });
function iniciar(tema = '') {
  const fila = montar(tema);
  S.sessao = fila.length ? { fila, i: 0, n: fila.length, res: [], tema, atual: novoAtual(fila[0]) } : null;
}
function responder(ok) {
  const s = S.sessao, id = s.fila[s.i], primeira = s.fila.indexOf(id) === s.i, dia = hoje();
  const era = devido(id), h = S.hist[id] || { e: 0, ok: 0, no: 0, ant: dia, vence: dia };
  if (primeira) ok ? h.ok++ : h.no++;
  if (!ok) { h.e = 0; h.ant = dia; h.vence = somar(dia, 1); }
  else if (primeira && era) { h.e = Math.min(h.e + 1, INTERVALOS.length); h.ant = dia; h.vence = somar(dia, INTERVALOS[h.e - 1]); }
  S.hist[id] = h;
  S.dias[dia] = (S.dias[dia] || 0) + 1;
  s.res[s.i] = ok ? 1 : 0;
  s.atual.feito = true; s.atual.ok = ok;
  if (!ok && s.fila.filter(i => i === id).length < 3) s.fila.push(id); // volta no fim desta sessão
  desenhar();
  $('#folha [data-a=proxima]')?.focus({ preventScroll: true });
}
function diasSeguidos() {
  let d = hoje(), n = 0;
  if (!S.dias[d]) d = somar(d, -1);
  while (S.dias[d]) { n++; d = somar(d, -1); }
  return n;
}

/* ---------- Voz ---------- */
const VOZ = 'speechSynthesis' in window ? window.speechSynthesis : null;
function escolherVoz() {
  if (!VOZ) return null;
  const todas = VOZ.getVoices().filter(v => /^en([-_]|$)/i.test(v.lang));
  const gb = todas.filter(v => /^en[-_]GB/i.test(v.lang));
  const preferidas = l => l.find(v => /premium|enhanced|natural/i.test(v.name)) || l.find(v => /daniel|kate|serena|martha|sonia|google uk english female/i.test(v.name)) || l[0];
  return preferidas(gb) || preferidas(todas.filter(v => /^en[-_](AU|IE|NZ)/i.test(v.lang))) || preferidas(todas) || null;
}
const paraFala = t => t
  .replace(/NZ\$([\d.,]*\d)\s*million/g, '$1 million New Zealand dollars')
  .replace(/€([\d.,]*\d)\s*m(illion)?\b/g, '$1 million euros')
  .replace(/___/g, '');
let falaAtual;
function falar(texto, lento) {
  if (!VOZ) return avisar('Este aparelho não oferece leitura em voz alta.');
  pararSom(); VOZ.cancel();
  const u = falaAtual = new SpeechSynthesisUtterance(paraFala(texto)), v = escolherVoz();
  if (!v && VOZ.getVoices().length) return avisar('Este aparelho não tem voz em inglês instalada.');
  if (v) u.voice = v;
  u.lang = v ? v.lang.replace('_', '-') : 'en-GB';
  u.rate = lento ? 0.6 : 0.95;
  u.onerror = e => { if (!['canceled', 'interrupted'].includes(e.error)) avisar('Não consegui ler a frase. Toque de novo.'); };
  VOZ.speak(u);
}
const calar = () => { if (VOZ) VOZ.cancel(); };
const botoesOuvir = repetir => { const b = (VOZ ? '<button class="sec" data-a="ouvir">Ouvir</button><button class="sec" data-a="lento">Devagar</button>' : '') + (repetir && PODE_GRAVAR ? '<button class="sec" data-a="repetir">Repetir</button>' : ''); return S.ajustes.silencio || !b ? '' : `<div class="dupla">${b}</div>`; };

/* ---------- Telas ---------- */
let tela = 'praticar', avisoT;
function avisar(t) { const a = $('#aviso'); a.textContent = t; a.hidden = false; clearTimeout(avisoT); avisoT = setTimeout(() => { a.hidden = true; }, 3500); }
const IPHONE = /iPhone|iPad|iPod/.test(navigator.userAgent), INSTALADO = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const convite = () => IPHONE && !INSTALADO ? '<p class="instalar">Antes de praticar, toque em Compartilhar e em “Adicionar à Tela de Início”. O progresso feito aqui no Safari não passa para o app instalado.</p>' : '';

function por(topo, corpo, folha = '', classe = '') {
  $('#topo').innerHTML = topo; $('#corpo').innerHTML = corpo;
  const f = $('#folha'); f.innerHTML = folha; f.className = classe; f.hidden = !folha;
}
function desenhar() {
  salvar();
  $('#menu [data-tela=falar]').hidden = S.ajustes.silencio;
  document.querySelectorAll('#menu button').forEach(b => b.dataset.tela === tela ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  ({ praticar: telaPraticar, escrever: telaEscrever, falar: telaFalar, progresso: telaProgresso, ajustes: telaAjustes })[tela]();
}
function irPara(t) { largarVoz(); tela = t; if (t === 'praticar' && (!S.sessao || acabou())) iniciar(); desenhar(); $('#rolo').scrollTop = 0; }
const acabou = () => S.sessao.i >= S.sessao.fila.length;

function telaPraticar() {
  const s = S.sessao;
  if (!s) return por('<h1>Sem exercícios</h1>', '<p>Não encontrei exercícios para praticar.</p>');
  if (acabou()) return telaFim();
  const x = POR[s.fila[s.i]], c = s.atual, repetida = s.fila.indexOf(x.id) < s.i;
  const topo = `<div class="passos" aria-hidden="true">${s.fila.map((_, i) => `<i class="${i < s.res.length ? (s.res[i] ? 'ok' : 'no') : i === s.i ? 'aqui' : ''}"></i>`).join('')}</div>
    <div class="meta"><span>${esc(nomeTema(x.tema))}</span><span>${repetida ? 'De novo' : `${s.i + 1} de ${s.n}`}</span></div>
    <p class="instrucao" id="instrucao">${en(x.instrucao || '')}</p>
    ${x.pergunta ? `<p class="pergunta">${en(x.pergunta).replace(/_{3}/g, '<span class="lacuna"><span aria-label="lacuna">&nbsp;</span></span>')}</p>` : ''}`;
  let corpo = convite();
  const trava = c.feito ? 'disabled' : '';
  if (x.tipo === 'escolher') {
    const o = opcoes(x);
    corpo += `<div class="opcoes" lang="en">${c.ord.map(i => { const k = !c.feito ? '' : i === 0 ? 'certa' : i === c.sel ? 'errada' : '';
      return `<button data-op="${i}" class="${k}" ${trava}><span>${esc(o[i])}</span>${k ? `<b lang="pt-BR">${k === 'certa' ? '✓ certa' : '✗ sua'}</b>` : ''}</button>`; }).join('')}</div>`;
  } else {
    if (x.tipo === 'corrigir') corpo += `<div class="trechos" lang="en">${x.trechos.map((t, i) => `<button data-tr="${i}" class="${c.sel === i ? 'sel' : ''}" aria-pressed="${c.sel === i}" ${trava}>${esc(t)}</button>`).join('')}</div>`;
    if (x.tipo === 'completar' || c.sel >= 0) {
      corpo += `<input type="text" id="resp" lang="en" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="Sua resposta" placeholder="${x.tipo === 'corrigir' ? 'Escreva a correção do trecho' : 'Sua resposta'}" value="${esc(c.v)}" ${trava}>`;
      if (!c.feito) corpo += `<div class="pilha"><button class="pri" data-a="conferir">Conferir</button>${botaoDitar()}${notaDitado()}</div>`;
    }
  }
  let folha = '';
  if (c.feito) {
    const [a, r, d] = partes(x), outras = x.tipo === 'completar' ? x.respostas.slice(1) : [];
    const trechoCerto = x.tipo === 'corrigir' && !c.ok && x.trechos[c.sel] === x.errado;
    const mostra = !(x.tipo === 'escolher' && !x.pergunta.includes('___') && c.ok);
    folha = `<h2>${c.ok ? 'Certo' : trechoCerto ? 'Trecho certo, correção não' : 'Ainda não'}</h2>
      ${mostra ? `<p class="frase" lang="en">${a || d.trim() ? `${esc(a)}<mark>${esc(r)}</mark>${esc(d)}` : esc(r)}</p>` : ''}
      ${outras.length ? `<p class="tambem">Também vale: <span lang="en">${esc(outras.join(', '))}</span></p>` : ''}
      <p>${en(x.regra || '')}</p>${botoesOuvir(true)}
      <button class="pri" data-a="proxima">${s.i + 1 < s.fila.length ? 'Próxima' : 'Terminar'}</button>`;
  }
  if (c.feito && repetindo) return por(topo, corpo, folhaRepetir(frase(x)));
  por(topo, corpo, folha, c.ok ? '' : 'no');
}
function telaFim() {
  const s = S.sessao, certos = s.res.slice(0, s.n).filter(Boolean).length, d = diasSeguidos();
  por(`<h1>Sessão concluída</h1><p class="placar">${certos} de ${s.n}</p><p>${certos === s.n ? 'Tudo certo de primeira.' : 'Os que você errou voltam amanhã.'}</p>`,
    `<p>${d === 1 ? 'Primeiro dia da sequência.' : `${d} dias seguidos.`} Hoje você fez ${S.dias[hoje()] || 0} exercícios.</p>
    <div class="pilha"><button class="pri" data-a="mais">Mais ${POR_SESSAO}</button><button class="sec" data-tela="progresso">Ver progresso</button></div>`);
}

function telaEscrever() {
  const l = escritos(), w = S.escrita;
  if (!l.length) return por('<h1>Escrever</h1>', '<p>Não há exercícios de escrita.</p>');
  if (w.i >= l.length) w.i = 0;
  const x = l[w.i], visto = !!w.visto[x.id], m = Array.isArray(w.marcas[x.id]) ? w.marcas[x.id] : [];
  por(`<div class="meta"><span>Escrita curta</span><span>${w.i + 1} de ${l.length}</span></div>
    <p class="pergunta" style="margin-top:14px">${en(x.pergunta)}</p>
    ${x.tabela ? `<table lang="en">${x.tabela.map((r, i) => `<tr>${r.map(d => i ? `<td>${esc(d)}</td>` : `<th>${esc(d)}</th>`).join('')}</tr>`).join('')}</table>` : ''}`,
    `<textarea id="texto" lang="en" autocorrect="off" spellcheck="false" aria-label="Seu texto" placeholder="Escreva em inglês">${esc(S.textos[x.id])}</textarea>
    ${visto ? `<div class="bloco" style="margin-top:22px"><h2>Confira o seu texto</h2>${x.checklist.map((t, i) => `<label class="item"><input type="checkbox" data-marca="${i}" ${m[i] ? 'checked' : ''}><span>${en(t)}</span></label>`).join('')}
      <div class="modelo"><h2>Um modelo possível</h2><p lang="en">${esc(x.modelo)}</p>${botoesOuvir().replace('"dupla"', '"dupla" style="margin-top:14px"')}</div></div>` : ''}
    <div class="pilha">${botaoDitar()}${notaDitado()}${visto ? '' : '<button class="pri" data-a="ver">Ver checklist e modelo</button>'}
      <button class="${visto ? 'pri' : 'sec'}" data-a="corrigirNoClaude">Corrigir no Claude</button><p class="dica centro">Envia o enunciado e o seu texto para o Claude. Exige internet.</p>
      ${l.length > 1 ? '<div class="dupla"><button class="sec" data-a="ant">Anterior</button><button class="sec" data-a="seg">Seguinte</button></div>' : ''}
      ${visto ? '<button class="sec" data-a="refazer">Apagar e escrever de novo</button>' : ''}</div>`);
}

function telaProgresso() {
  const t = porTema(), n = S.dias[hoje()] || 0, d = diasSeguidos();
  const lista = TEMAS.filter(x => t[x.id]);
  const fracos = lista.filter(x => t[x.id].no > 0).sort((a, b) => taxaErro(t[b.id]) - taxaErro(t[a.id])).slice(0, 3);
  const linha = (x, ex) => { const a = t[x.id], r = a.ok + a.no, p = r ? Math.round(a.ok / r * 100) : 0;
    return `<button data-tema="${esc(x.id)}"><span class="linha"><strong>${esc(x.nome)}</strong><span>${r ? `${p}% de ${r}` : 'sem respostas'}</span></span>
      ${ex && x.certo ? `<span class="exemplo"><s>${esc(x.errado)}</s> → <b>${esc(x.certo)}</b></span>` : `<span class="barra" style="display:block"><i style="width:${p}%"></i></span>`}</button>`; };
  por(`<h1>Progresso</h1><div class="numeros"><div><b>${n}</b><span>${n === 1 ? 'exercício' : 'exercícios'} hoje</span></div><div><b>${d}</b><span>${d === 1 ? 'dia seguido' : 'dias seguidos'}</span></div></div>`,
    `<div class="bloco"><h2>Temas mais fracos</h2>${fracos.length ? `<p>Toque em um para praticar 5 dele.</p><div class="temas">${fracos.map(x => linha(x, true)).join('')}</div>` : '<p>Aparecem aqui quando você errar algum exercício.</p>'}</div>
     <div class="bloco"><h2>Acertos por tema</h2><p>Conta só a primeira tentativa em cada sessão.</p><div class="temas">${lista.map(x => linha(x)).join('')}</div></div>`);
}

function telaAjustes() {
  const v = escolherVoz(), p = S.ajustes.prova, falta = p ? Math.round((new Date(p + 'T12:00') - new Date(hoje() + 'T12:00')) / 864e5) : 0;
  por('<h1>Ajustes</h1>',
    `${convite()}<div class="bloco"><label for="prova"><h2>Data da prova</h2></label><p style="margin-bottom:10px">Até lá, nenhum exercício fica mais de ${LIMITE_PROVA} dias sem voltar. A data fica só neste aparelho.</p>
      <input type="date" id="prova" value="${esc(p)}">${p ? `<p>${falta > 1 ? `Faltam ${falta} dias.` : falta === 1 ? 'A prova é amanhã.' : falta === 0 ? 'A prova é hoje.' : 'Esta data já passou, então o limite está desligado.'}</p><div class="pilha"><button class="sec" data-a="semprova">Apagar data</button></div>` : ''}</div>
    <div class="bloco"><label class="chave"><span>Modo silencioso</span><input type="checkbox" role="switch" id="silencio" ${S.ajustes.silencio ? 'checked' : ''}></label><p>Esconde som, ditado e gravação. Todos os exercícios funcionam sem eles.</p></div>
    <div class="bloco"><h2>Microfone e privacidade</h2><p>O app só pede o microfone quando você toca em um botão de gravar ou ditar. As gravações ficam neste aparelho e são apagadas ao sair do exercício, salvo se você guardar.</p><p style="margin-top:8px">O ditado, no app ou no teclado, pode usar servidores da Apple e exigir internet.</p><p style="margin-top:8px">“Corrigir no Claude” envia só o enunciado e o texto daquele exercício.</p></div>
    <div class="bloco"><h2>Voz</h2><p>${v ? `Usando ${esc(v.name)} (${/GB/i.test(v.lang) ? 'inglês britânico' : 'outro inglês: não achei voz britânica'}).` : 'Nenhuma voz em inglês encontrada neste aparelho.'}</p>${v && !S.ajustes.silencio ? '<div class="pilha"><button class="sec" data-a="testar">Testar a voz</button></div>' : ''}</div>
    <div class="bloco"><label for="projeto"><h2>Projeto do Claude</h2></label><p style="margin-bottom:10px">Com um link salvo, “Corrigir no Claude” abre esse projeto e deixa o texto copiado para você colar. Sem link, abre uma conversa nova com o texto pronto. O link fica só neste aparelho.</p>
      <input type="text" id="projeto" inputmode="url" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Cole o link do projeto" value="${esc(S.ajustes.projeto)}">${S.ajustes.projeto ? '<div class="pilha"><button class="sec" data-a="semprojeto">Apagar link</button></div>' : ''}</div>
    <div class="bloco"><h2>Cópia do progresso</h2><p>Guarda histórico e textos em um arquivo. A data da prova, o link do projeto e as gravações não vão junto.</p>
      <div class="pilha"><button class="sec" data-a="exportar">Exportar</button><button class="sec" data-a="importar">Importar</button></div><input type="file" id="arquivo" accept=".json,application/json" hidden></div>
    <div class="bloco"><h2>Uso sem internet</h2><p id="offline">Verificando…</p></div>
    ${PROBLEMAS.length ? `<div class="bloco"><h2>Exercícios com problema</h2><p>Ficaram de fora até serem corrigidos em exercicios.json:</p>${PROBLEMAS.map(t => `<p>${esc(t)}</p>`).join('')}</div>` : ''}
    <div class="bloco"><h2>Começar do zero</h2><p>Apaga o histórico, os textos e as gravações deste aparelho.</p><div class="pilha"><button class="sec" data-a="zerar">Zerar progresso</button></div></div>`);
  prontoOffline().then(ok => { const o = $('#offline'); if (o) o.textContent = ok ? `Pronto: ${EX.length} exercícios guardados no aparelho.` : 'Ainda não está pronto. Abra o app uma vez com internet.'; });
}
async function prontoOffline() {
  try { return !!navigator.serviceWorker?.controller && !!await caches.match('exercicios.json'); } catch (e) { return false; }
}

/* ---------- Ações ---------- */
function conferir() {
  const s = S.sessao, x = POR[s.fila[s.i]], c = s.atual, campo = $('#resp');
  if (c.feito || !campo) return;
  pararDitado(); explicando = false;
  if (!c.v.trim()) return campo.focus();
  campo.blur();
  let ok = x.respostas.some(r => normal(r) === normal(c.v));
  if (x.tipo === 'corrigir') {
    const i = x.trechos.indexOf(x.errado), inteira = r => normal(x.trechos.map((t, j) => j === i ? r : t).join(' '));
    ok = c.sel === i && (ok || x.respostas.some(r => inteira(r) === normal(c.v)));
  } else ok = ok || x.respostas.some(r => normal(partes({ ...x, respostas: [r] }).join('')) === normal(c.v));
  responder(ok);
}
function copiarTexto(t) { // síncrono, para funcionar no mesmo toque que abre o Claude
  const a = document.createElement('textarea'); a.value = t; a.readOnly = true; a.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px'; document.body.append(a);
  a.select(); a.setSelectionRange(0, t.length);
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) { }
  a.remove(); return ok;
}
const itemTexto = () => tela === 'falar' ? falas()[S.fala] : escritos()[S.escrita.i]; // exercício ao qual o campo de texto pertence
function pedidoCorrecao(x) {
  if (x.tipo === 'falar') return `Corrija minha resposta de Speaking (IELTS Academic). Ela foi falada e transcrita, então ignore pontuação e possíveis falhas do ditado, e não avalie pronúncia. Responda em português, de forma curta: 1) os erros, cada um com a regra em uma frase; 2) uma versão mais natural, no meu nível; 3) se respondi à pergunta com motivo e exemplo; 4) uma coisa para eu treinar. Use grafia britânica.\n\nPergunta: ${x.pergunta}\n\nMinha resposta: ${S.textos[x.id].trim()}`;
  return `Corrija meu exercício de escrita em inglês (IELTS Academic). Responda em português, de forma curta: 1) os erros, cada um com a regra em uma frase; 2) a versão corrigida; 3) uma coisa para eu treinar. Use grafia britânica.\n\nEnunciado: ${x.pergunta}${x.tabela ? '\nDados: ' + x.tabela.map(r => r.join(' | ')).join('; ') : ''}\n\nMinha resposta: ${S.textos[x.id].trim()}`;
}
function corrigirNoClaude() {
  const x = itemTexto();
  if (!(S.textos[x.id] || '').trim()) { $('#texto').focus(); return avisar('Escreva sua resposta primeiro.'); }
  pararDitado();
  const t = pedidoCorrecao(x), copiou = copiarTexto(t);
  if (!navigator.onLine) return avisar(copiou ? 'Sem internet. O texto foi copiado: cole no Claude quando voltar.' : 'Sem internet. Tente de novo quando voltar.');
  const a = document.createElement('a'); const noProjeto = S.ajustes.projeto && copiou; // o Claude não aceita texto pronto em link de projeto
  a.href = noProjeto ? S.ajustes.projeto : 'https://claude.ai/new?q=' + encodeURIComponent(t); a.target = '_blank'; a.rel = 'noopener noreferrer';
  a.click();
  if (noProjeto) avisar('Texto copiado. No projeto, toque no campo de mensagem e cole.');
  else if (S.ajustes.projeto) avisar('Não consegui copiar o texto, então abri uma conversa fora do projeto.');
  else if (copiou) avisar('Se o Claude abrir vazio, é só colar: o texto já foi copiado.');
}
async function exportar() {
  const { sessao, ajustes, ...resto } = S;
  const texto = JSON.stringify({ app: CHAVE, ...resto }, null, 1), nome = `treino-ingles-${hoje()}.json`;
  const arq = new File([texto], nome, { type: 'application/json' });
  if (IPHONE && navigator.canShare?.({ files: [arq] })) {
    try { await navigator.share({ files: [arq] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(arq); a.download = nome; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
async function importar(arq) {
  let o; try { o = JSON.parse(await arq.text()); } catch (e) { }
  if (!o || o.app !== CHAVE || !o.hist) return avisar('Este arquivo não é uma cópia do progresso deste app.');
  if (!confirm('Substituir o progresso deste aparelho pelo do arquivo?')) return;
  S = limpar({ ...o, ajustes: S.ajustes, sessao: null });
  iniciar(); desenhar(); avisar('Progresso importado.');
}
const ACOES = {
  ...ACOES_VOZ,
  conferir,
  proxima() { largarVoz(); const s = S.sessao; s.i++; if (!acabou()) s.atual = novoAtual(s.fila[s.i]); desenhar(); $('#rolo').scrollTop = 0; $('#rolo').focus({ preventScroll: true }); },
  mais() { iniciar(); desenhar(); },
  ouvir() { falar(textoOuvir()); },
  lento() { falar(textoOuvir(), true); },
  testar() { falar('The figure doubled over the period.'); },
  ver() { const x = escritos()[S.escrita.i]; if (!(S.textos[x.id] || '').trim()) { $('#texto').focus(); return avisar('Escreva sua resposta primeiro.'); } S.escrita.visto[x.id] = true; S.dias[hoje()] = (S.dias[hoje()] || 0) + 1; desenhar(); },
  corrigirNoClaude,
  ant() { mudarEscrita(-1); }, seg() { mudarEscrita(1); },
  refazer() { const id = escritos()[S.escrita.i].id; if (!confirm('Apagar este texto?')) return; delete S.textos[id]; delete S.escrita.visto[id]; delete S.escrita.marcas[id]; desenhar(); $('#rolo').scrollTop = 0; },
  semprojeto() { S.ajustes.projeto = ''; desenhar(); avisar('Link apagado.'); },
  semprova() { S.ajustes.prova = ''; desenhar(); },
  exportar, importar() { $('#arquivo').click(); },
  async zerar() { if (!confirm('Apagar todo o progresso, os textos e as gravações deste aparelho? Isso não pode ser desfeito.')) return; try { await banco('readwrite', s => s.clear()); } catch (e) { } S = { ...vazio(), ajustes: S.ajustes }; iniciar(); desenhar(); avisar('Progresso apagado.'); }
};
function textoOuvir() { const x = tela === 'escrever' ? escritos()[S.escrita.i] : tela === 'falar' ? falas()[S.fala] : POR[S.sessao.fila[S.sessao.i]]; return x.ouvir || frase(x); }
function mudarEscrita(d) { largarVoz(); const n = escritos().length; S.escrita.i = (S.escrita.i + d + n) % n; desenhar(); $('#rolo').scrollTop = 0; }

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
  if (d.a) ACOES[d.a](b);
  else if (d.tela) irPara(d.tela);
  else if (d.tema) { largarVoz(); iniciar(d.tema); tela = 'praticar'; desenhar(); $('#rolo').scrollTop = 0; }
  else if (d.op != null) { S.sessao.atual.sel = +d.op; responder(+d.op === 0); }
  else if (d.tr != null) { S.sessao.atual.sel = +d.tr; desenhar(); $('#resp').focus({ preventScroll: true }); }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'resp') S.sessao.atual.v = t.value;
  else if (t.id === 'texto') S.textos[itemTexto().id] = t.value;
  else return;
  salvar();
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'prova') { S.ajustes.prova = t.value; desenhar(); }
  else if (t.id === 'projeto') {
    const l = linkProjeto(t.value);
    if (t.value.trim() && !l) return avisar('Este não parece um link de projeto do Claude. Ele começa com claude.ai/project/');
    S.ajustes.projeto = l; desenhar(); avisar(l ? 'Projeto salvo neste aparelho.' : 'Link apagado.');
  }
  else if (t.id === 'silencio') { S.ajustes.silencio = t.checked; if (t.checked) largarVoz(); desenhar(); }
  else if (t.id === 'arquivo') { if (t.files[0]) importar(t.files[0]); t.value = ''; }
  else if (t.dataset.marca != null) { const m = S.escrita.marcas, id = escritos()[S.escrita.i].id; if (!Array.isArray(m[id])) m[id] = []; m[id][+t.dataset.marca] = t.checked; salvar(); }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'resp') { e.preventDefault(); conferir(); } });
document.addEventListener('focusout', () => setTimeout(() => window.scrollTo(0, 0), 50)); // o teclado do iPhone desloca a página
document.addEventListener('visibilitychange', () => { if (document.hidden) calar(); });

/* ---------- Início ---------- */
(async () => {
  try {
    const r = await fetch('exercicios.json'); if (!r.ok) throw Error('arquivo não encontrado');
    carregar(await r.json());
  } catch (e) {
    return por('<h1>Não consegui abrir os exercícios</h1>', `<p>Confira a internet e abra o app de novo. Se você editou exercicios.json, pode haver um erro no arquivo.</p><p class="exemplo">${esc(e.message)}</p>`);
  }
  let salvo = null; try { salvo = JSON.parse(localStorage.getItem(CHAVE)); } catch (e) { }
  S = limpar(salvo);
  if (!S.sessao) iniciar();
  desenhar();
  if (VOZ) { VOZ.getVoices(); VOZ.addEventListener?.('voiceschanged', () => { if (tela === 'ajustes' && document.activeElement?.id !== 'prova') telaAjustes(); }); }
  navigator.storage?.persist?.().catch(() => { });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
})();
