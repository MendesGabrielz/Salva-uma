const ANOS = [...new Set(MUSICAS.map(m => m.ano))];
const DO_ANO = ANOS.map(ano => MUSICAS.filter(m => m.ano === ano));
// Cada década tem o cenário do jeito que se ouvia música nela.
const CENAS = { 197: 'vinil', 198: 'fita', 199: 'cd', 200: 'mp3', 201: 'paredao', 202: 'zap' };
const cena = ano => CENAS[Math.floor(ano / 10)];
const VAZIO = '-'.repeat(ANOS.length);
const $ = s => document.querySelector(s);
const tela = $('#tela');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const guarda = (k, v) => { try { localStorage.setItem('salva-' + k, v); } catch {} };
const le = k => { try { return localStorage.getItem('salva-' + k); } catch { return null; } };

let escolhas = validaEscolhas(le('escolhas'), ANOS.length) || VAZIO;
let atual = 0;
let torneio = null;   // { fila, passou, base } com posições de ANOS; base = escolhas que entraram na chave

const salva = (base, i) => base[i] === '-' ? null : DO_ANO[i][+base[i]];
const quantas = base => [...base].filter(c => c !== '-').length;

// Ano em que a pessoa decidiu começar. Os anteriores só contam se ela escolheu algo neles.
let comeco = ANOS.includes(+le('comeco')) ? ANOS.indexOf(+le('comeco')) : 0;
const comecaEm = i => { comeco = i; guarda('comeco', ANOS[i]); };
const conta = i => i >= comeco || escolhas[i] !== '-';
const totalAnos = () => ANOS.filter((_, i) => conta(i)).length;
const proximoVazio = () => escolhas.indexOf('-', comeco);

// O álbum recebido por link fica guardado para comparar no fim. Abrir o próprio link não conta como amigo.
const doLink = validaEscolhas(new URLSearchParams(location.hash.slice(1)).get('s'), ANOS.length);
const chegou = doLink && doLink !== escolhas && quantas(doLink) ? doLink : null;
if (chegou) guarda('amigo', marca(chegou));
const amigo = chegou || validaEscolhas(le('amigo'), ANOS.length);
const daParaComparar = () => amigo && comparaAlbuns(escolhas, amigo).juntos.length > 0;

/* ---------- Áudio ---------- */
const audio = new Audio();
let tocando = null, cortar;
audio.ontimeupdate = () => { const i = $('.disco.tocando i'); if (i && audio.duration) i.style.width = audio.currentTime / audio.duration * 100 + '%'; };
audio.onended = paraPrevia;

function paraPrevia() {
  clearTimeout(cortar);
  audio.pause();
  tocando = null;
  document.querySelectorAll('.disco.tocando').forEach(d => { d.classList.remove('tocando'); d.setAttribute('aria-pressed', 'false'); d.querySelector('i').style.width = 0; });
}

// O endereço do trecho no Deezer vence em minutos, por isso é pedido na hora. JSONP porque a API não libera CORS.
const trechos = new Map();
function trecho(id) {
  const salvo = trechos.get(id);
  if (salvo && Date.now() - salvo.hora < 6e5) return salvo.url;
  const url = new Promise((ok, erro) => {
    const s = document.createElement('script'), nome = `dz${id}`;
    const fim = f => v => { clearTimeout(prazo); s.remove(); window[nome] = () => {}; f(v); };
    const falhou = fim(e => { trechos.delete(id); erro(e); });
    const prazo = setTimeout(falhou, 8000);
    window[nome] = j => j.preview ? fim(ok)(j.preview) : falhou();
    s.onerror = falhou;
    s.src = `https://api.deezer.com/track/${id}?output=jsonp&callback=${nome}`;
    document.head.append(s);
  });
  trechos.set(id, { url, hora: Date.now() });
  return url;
}

async function tocaPrevia(m, disco) {
  if (tocando === m) return paraPrevia();
  paraPrevia();
  tocando = m;
  disco.classList.add('tocando');
  disco.setAttribute('aria-pressed', 'true');
  try {
    const url = await trecho(m.dz);
    if (tocando !== m) return;   // trocou de música antes de carregar
    audio.src = url;
    await audio.play();
  } catch (e) {
    if (e?.name === 'AbortError' || tocando !== m) return;
    paraPrevia();
    avisa('Este trecho não carregou. Tente de novo.');
  }
}

/* ---------- Telas ---------- */
let show = null;   // apresentação em curso: { i, n, cartas, prazo }
let sumir;
function avisa(txt) { $('#aviso').textContent = txt; clearTimeout(sumir); sumir = setTimeout(() => $('#aviso').textContent = '', 3500); }

function mostra(html, nome) {
  clearTimeout(show?.prazo);
  show = null;
  paraPrevia();
  document.body.className = nome;
  tela.innerHTML = html;
  scrollTo(0, 0);
}

const disco = (i, n) => { const m = DO_ANO[i][n]; return `<button class="disco" data-acao="previa" data-i="${i}" data-n="${n}" aria-pressed="false" aria-label="Tocar trecho de ${esc(m.t)}, ${esc(m.a)}"><span class="midia"></span><img src="${esc(m.capa)}" alt="" loading="lazy"><i></i></button>`; };
const textos = m => `<p class="nome">${esc(m.t)}</p><p class="artista">${esc(m.a)}</p>`;
const arquivo = m => m.t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') + '.mp3';
const cartao = (i, n, botao, classe = '', selo = '') => {
  const m = DO_ANO[i][n], c = cena(m.ano);
  const topo = c === 'mp3' ? `<span class="janela" aria-hidden="true">${arquivo(m)}</span>` : c === 'zap' ? '<span class="encaminhada" aria-hidden="true">Encaminhada</span>' : '';
  return `<li class="musica ${c} ${classe}">${topo}${disco(i, n)}<div class="ficha">${textos(m)}${botao}</div>${selo}</li>`;
};

function inicio() {
  const n = quantas(escolhas), vazio = proximoVazio();
  const decadas = [['Vinil', 1970], ['Fita K7', 1980], ['CD de camelô', 1990], ['MP3', 2000], ['Paredão', 2010], ['Áudio no zap', 2020]];
  mostra(`<div class="muro-letra">
      <h1>Salva uma</h1>
      <p>10 sucessos do Brasil por ano, de ${ANOS[0]} a ${ANOS.at(-1)}. Só um se salva.</p>
      <div class="linha">
        <button class="cheio" data-acao="continuar">${vazio < 0 ? 'Ver meu álbum' : `${n ? 'Continuar' : 'Começar'} em ${ANOS[vazio]}`}</button>
        ${n && vazio >= 0 ? '<button data-acao="resultado">Ver meu álbum</button>' : ''}
        ${daParaComparar() ? '<button data-acao="combina">Comparar com o amigo</button>' : ''}
        ${n > 1 ? '<button data-acao="mata">Deathmatch</button>' : ''}
        ${n ? '<button data-acao="ranking">Ranking do Brasil</button>' : ''}
        ${n ? '<button data-acao="zerar">Começar do zero</button>' : ''}
      </div>
      <div class="pula">
        <label for="pula-ano">Pule para o ano</label>
        <select id="pula-ano">${ANOS.map((a, k) => `<option value="${k}" ${k === (comeco || ANOS.indexOf(1990)) ? 'selected' : ''}>${a}</option>`).join('')}</select>
        <button data-acao="pular">Começar daqui</button>
      </div>
    </div>
    <ul class="vitrine">${decadas.map(([nome, ano]) => { const i = ANOS.indexOf(ano) + Math.floor(Math.random() * Math.min(10, ANOS.length - ANOS.indexOf(ano))); return cartao(i, Math.floor(Math.random() * 10), `<button class="salvar" data-acao="pular" data-i="${ANOS.indexOf(ano)}" aria-label="${nome}: ir para ${ano}">${nome}<br>Ir para ${ano}</button>`); }).join('')}</ul>
    <p class="creditos">Músicas escolhidas entre as mais bem colocadas do <a href="https://maistocadas.mus.br/" target="_blank" rel="noopener">Mais Tocadas</a>, só artistas do Brasil. De 2015 em diante, a base são os rankings da Pro-Música Brasil, que soma as plataformas de streaming, e as retrospectivas de Spotify, Deezer e YouTube. Capas e trechos do Deezer. Os votos são anônimos: guardamos só um código aleatório do seu navegador.</p>
    <footer class="assina"><b>Feito por Gabriel Mendes</b>
      <a href="https://www.instagram.com/mendes_gabrielz/" target="_blank" rel="noopener">Instagram: @mendes_gabrielz</a>
      <a href="https://github.com/MendesGabrielz" target="_blank" rel="noopener">GitHub: MendesGabrielz</a>
      <a href="mailto:gm808397@gmail.com">gm808397@gmail.com</a></footer>`, 'muro');
}

const RECADOS = {
  vinil: 'Puxe um disco da caixa e escute.', fita: 'Só cabe uma nesta fita.', cd: 'Pode testar antes de levar.',
  mp3: 'Comunidade: Eu só salvo uma', paredao: 'Aumenta o som e escolhe uma.', zap: '10 áudios encaminhados'
};

function jogo(i, votou = false) {
  atual = i;
  const c = cena(ANOS[i]);
  mostra(`<header class="topo">
      <h1 class="ano">${ANOS[i]}</h1>
      <p class="recado">${RECADOS[c]}<br>${quantas(escolhas)} de ${totalAnos()} anos salvos</p>
      <nav class="linha">
        <button data-acao="ano" data-i="${i - 1}" ${i ? '' : 'hidden'}>Ano anterior</button>
        <select id="ir-ano" aria-label="Ir para o ano">${ANOS.map((a, k) => `<option value="${k}" ${k === i ? 'selected' : ''}>${a}${escolhas[k] === '-' ? '' : ' ✓'}</option>`).join('')}</select>
        <button data-acao="ano" data-i="${i + 1}">${i + 1 < ANOS.length ? 'Próximo ano' : rotuloFim()}</button>
        <button data-acao="inicio">Sair</button>
      </nav>
    </header>
    <ul class="grade">${DO_ANO[i].map((m, n) => { const s = escolhas[i] === String(n); return cartao(i, n, escolhas[i] === '-' ? `<button class="salvar" data-acao="salvar" data-n="${n}" aria-label="Salvar ${esc(m.t)}">Salvar</button>` : '', s ? 'escolhida' : '', escolhas[i] === '-' ? '' : `<a class="spotify" href="${noSpotify(m)}" target="_blank" rel="noopener" aria-label="Abrir ${esc(m.t)} no Spotify" title="Abrir no Spotify">${LOGO_SPOTIFY}</a>`); }).join('')}</ul>
    <div id="barra" role="status"></div>`, c);
  if (escolhas[i] !== '-') mostraVotos(i, votou);
  else if (!vistos.has(i)) apresenta(i);
}

const fim = () => daParaComparar() ? combina() : resultado();
const rotuloFim = () => daParaComparar() ? 'Ver se combinam' : 'Ver meu álbum';
const LOGO_SPOTIFY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/></svg>';
// shortcut: abre a busca, não a faixa exata; guardar o id do Spotify na lista se a versão errada incomodar.
const noSpotify = m => 'https://open.spotify.com/search/' + encodeURIComponent(`${m.t} ${m.a}`.normalize('NFC').replace(/[%/?#\\]/g, ' '));   // esses símbolos travam a busca de lá
const avanca = i => i + 1 < ANOS.length ? jogo(i + 1) : fim();

/* ---------- Apresentação: uma música por vez, no meio da tela ---------- */
const vistos = new Set();
const SEGUNDOS = 5;
let fimDoShow = 0;

function apresenta(i) {
  vistos.add(i);
  show = { i, n: -1, cartas: [...document.querySelectorAll('.grade .musica')] };
  document.body.classList.add('mostrando');
  DO_ANO[i].forEach(m => trecho(m.dz).catch(() => {}));   // deixa os endereços prontos para não haver silêncio
  proxima();
}

async function proxima() {
  const s = show, antes = s.cartas[s.n];
  clearTimeout(s.prazo);
  paraPrevia();
  if (antes) { antes.classList.remove('palco'); antes.style.translate = antes.style.scale = ''; }
  const n = ++s.n, carta = s.cartas[n];
  if (!carta) return encerraShow();
  const r = carta.getBoundingClientRect(), escala = Math.min(innerHeight * .72 / r.height, innerWidth * .82 / r.width, 2.2);
  carta.style.translate = `${innerWidth / 2 - r.left - r.width / 2}px ${innerHeight / 2 - 34 - r.top - r.height / 2}px`;
  carta.style.scale = escala;
  carta.classList.add('visto', 'palco');
  $('#barra').innerHTML = `<span>${n + 1} de ${s.cartas.length}. Clique para a próxima</span><button data-acao="todas">Mostrar todas</button>`;
  const m = DO_ANO[s.i][n];
  await tocaPrevia(m, carta.querySelector('.disco'));
  if (show === s && s.n === n) s.prazo = setTimeout(proxima, (tocando === m ? SEGUNDOS : 2) * 1000);
}

function encerraShow() {
  clearTimeout(show.prazo);
  paraPrevia();
  show.cartas.forEach(c => { c.classList.remove('palco'); c.style.translate = c.style.scale = ''; });
  show = null;
  document.body.classList.remove('mostrando');
  fimDoShow = Date.now();
  $('#barra').innerHTML = '<span>Qual você salva? Só dá para trocar começando do zero.</span>';
}

/* ---------- Votos ---------- */
const novoId = () => { const v = crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`; guarda('id', v); return v; };
const eu = le('id') || novoId();

async function mostraVotos(i, votou) {
  const grade = $('.grade'), barra = $('#barra'), dz = salva(escolhas, i).dz;
  const dele = amigo && salva(amigo, i);
  const recado = !dele ? '' : dele.dz === dz ? '<span class="bateu">Bateu com o seu amigo!</span>' : `<span>Seu amigo salvou ${esc(dele.t)}</span>`;
  const seguir = `${recado}<button class="cheio" data-acao="ano" data-i="${i + 1}">${i + 1 < ANOS.length ? `Ir para ${ANOS[i + 1]}` : rotuloFim()}</button>`;
  barra.innerHTML = `<span>Contando os votos…</span>${seguir}`;
  let votos;
  try {
    // Repetir o mesmo voto não soma: serve também para reler o placar de um ano já votado.
    const r = await fetch('/api/votos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ano: ANOS[i], dz, id: eu }), signal: AbortSignal.timeout(6000) });
    if (!r.ok) throw new Error(r.status);
    votos = (await r.json()).votos;
  } catch {
    if (!grade.isConnected) return;
    if (votou) return avanca(i);   // sem placar, o jogo segue normalmente
    barra.innerHTML = `<span>Os votos não carregaram.</span>${seguir}`;
    return;
  }
  if (!grade.isConnected) return;
  const conta = DO_ANO[i].map(m => votos[m.dz] || 0), total = conta.reduce((a, b) => a + b, 0), maior = Math.max(...conta);
  const pct = conta.map(c => Math.round(c / total * 100));
  grade.querySelectorAll('.ficha').forEach((f, n) => f.insertAdjacentHTML('beforeend', `<p class="votos ${conta[n] === maior ? 'lider' : ''}" style="--p:${pct[n]}%"><b>${pct[n]}%</b></p>`));
  const meu = pct[+escolhas[i]];
  barra.innerHTML = `<span>${total === 1 ? `Você abriu a votação de ${ANOS[i]}` : `${meu}% salvaram a mesma que você, em ${total.toLocaleString('pt-BR')} votos`}</span>${seguir}`;
  if (total > 1) destacaFavorita(i, conta, votou);
}

// Contorna a mais salva pela comunidade e, logo depois do voto, toca um pedaço dela.
async function destacaFavorita(i, conta, toca) {
  const maior = Math.max(...conta), favoritas = conta.flatMap((c, n) => c === maior ? [n] : []);
  const cartas = document.querySelectorAll('.grade .musica');
  favoritas.forEach(n => { cartas[n].classList.add('favorita'); cartas[n].insertAdjacentHTML('beforeend', `<b class="faixa">${favoritas.length > 1 ? 'Empatada' : 'Mais salva'}</b>`); });
  if (!toca || tocando) return;
  const n = favoritas.includes(+escolhas[i]) ? +escolhas[i] : favoritas[0], m = DO_ANO[i][n];
  cartas[n].scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  await tocaPrevia(m, cartas[n].querySelector('.disco'));
  if (tocando === m) cortar = setTimeout(paraPrevia, 8000);
}

function resultado(base = escolhas, deAmigo = false) {
  const n = quantas(base), falta = !deAmigo && proximoVazio() >= 0;
  const decadas = [...new Set(ANOS.map(a => Math.floor(a / 10) * 10))];
  mostra(`<header class="capa-album">
      <h1>${deAmigo ? 'O álbum que te mandaram' : 'Meu álbum'}</h1>
      <p>${deAmigo ? `${n} ${n === 1 ? 'música salva' : 'músicas salvas'}. Salve as suas e veja se vocês combinam.` : falta ? `${n} de ${totalAnos()} músicas salvas` : `Completo: ${n} músicas salvas`}</p>
      <div class="linha">${deAmigo ? `<button class="cheio" data-acao="desafio">Jogar e comparar</button>${daParaComparar() ? '<button data-acao="combina">Ver se combinam</button>' : ''}` : `
        <button class="cheio" data-acao="imagem" ${n ? '' : 'disabled'}>Compartilhar imagem</button>
        <button data-acao="link" ${n ? '' : 'disabled'}>Desafiar um amigo</button>
        ${n >= MINIMO_ALMA ? '<button data-acao="alma">Minha alma musical</button>' : ''}
        ${n ? '<button data-acao="ranking">Ranking do Brasil</button>' : ''}
        ${daParaComparar() ? '<button data-acao="combina">Comparar com o amigo</button>' : ''}
        ${falta ? '<button data-acao="continuar">Continuar escolhendo</button>' : comeco ? `<button data-acao="antigos">Jogar desde ${ANOS[0]}</button>` : ''}`}
        ${n > 1 ? `<button data-acao="mata" data-amigo="${deAmigo ? 1 : ''}">Deathmatch</button>` : ''}
        <button data-acao="inicio">Início</button></div>
    </header>
    ${decadas.map(d => { const itens = ANOS.map((ano, i) => [ano, i]).filter(([ano, i]) => ano - ano % 10 === d && (deAmigo ? salva(base, i) : conta(i))); return itens.length ? `<section class="pagina"><h2>Anos ${String(d).slice(d < 2000 ? 2 : 0)}</h2><ul>${itens.map(([ano, i]) => { const m = salva(base, i); return m
      ? `<li class="figurinha"><b>${ano}</b>${disco(i, +base[i])}${textos(m)}</li>`
      : `<li><button class="vazia" data-acao="ano" data-i="${i}" aria-label="Escolher a música de ${ano}"><b>${ano}</b>Escolher</button></li>`; }).join('')}</ul></section>` : ''; }).join('')}`, 'album');
}

/* ---------- Correio elegante: o seu álbum contra o do amigo ---------- */
function combina() {
  const { juntos, iguais, pct } = comparaAlbuns(escolhas, amigo);
  const brigas = juntos.filter(i => !iguais.includes(i));
  // São 10 músicas por ano, então no chute dois álbuns batem em uns 10%.
  const veredito = pct >= 50 ? 'Podem dividir o mesmo fone.' : pct >= 30 ? 'Dá para montar uma playlist juntos.' : pct >= 15 ? 'Um escolhe a música da ida, o outro a da volta.' : 'Melhor cada um com o seu fone.';
  const figura = (base, i, topo) => `<div class="figurinha"><b>${topo}</b>${disco(i, +base[i])}${textos(salva(base, i))}</div>`;
  mostra(`<header class="correio">
      <div class="bilhete">
        <h1>Vocês combinam <strong>${pct}%</strong></h1>
        <p>${iguais.length ? `Salvaram a mesma música em ${iguais.length} de ${juntos.length} ${juntos.length === 1 ? 'ano' : 'anos'}.` : `Nenhuma igual em ${juntos.length} ${juntos.length === 1 ? 'ano' : 'anos'}.`} ${veredito}</p>
      </div>
      <div class="linha"><button class="cheio" data-acao="link">Mandar o meu de volta</button>
        ${proximoVazio() >= 0 ? '<button data-acao="continuar">Continuar escolhendo</button>' : ''}
        <button data-acao="resultado">Ver meu álbum</button><button data-acao="albumAmigo">Ver o álbum do amigo</button><button data-acao="inicio">Início</button></div>
    </header>
    ${iguais.length ? `<section class="pagina"><h2>Deu match</h2><ul>${iguais.map(i => `<li>${figura(escolhas, i, ANOS[i])}</li>`).join('')}</ul></section>` : ''}
    ${brigas.length ? `<section class="pagina"><h2>Deu briga</h2><ul class="brigas">${brigas.map(i => `<li><h3>${ANOS[i]}</h3>${figura(escolhas, i, 'Você')}${figura(amigo, i, 'Amigo')}</li>`).join('')}</ul></section>` : ''}`, 'junina');
}

/* ---------- Placar do Brasil ---------- */
let pedidoPlacar = null;
const placarBrasil = () => pedidoPlacar ||= fetch('/api/votos', { signal: AbortSignal.timeout(8000) })
  .then(async r => { if (!r.ok) throw new Error(r.status); const { anos } = await r.json(); return ANOS.map((a, i) => apura(DO_ANO[i].map(m => anos[a]?.[m.dz] || 0))); })
  .catch(e => { pedidoPlacar = null; throw e; });
const votados = () => ANOS.map((_, i) => i).filter(i => escolhas[i] !== '-');

// Só mostra os anos em que a pessoa já votou, para o ranking não entregar a favorita antes da hora.
async function ranking() {
  const meus = votados(), faltam = ANOS.length - meus.length;
  mostra(`<header class="encarte"><h1>Ranking do Brasil</h1><p>A mais salva de cada ano, atualizada de hora em hora.</p>
      <div class="linha">${proximoVazio() >= 0 ? '<button data-acao="continuar">Continuar escolhendo</button>' : ''}<button data-acao="resultado">Ver meu álbum</button><button data-acao="inicio">Início</button></div></header>
    <div id="gondola"><p class="aviso-mercado" role="status">Contando os votos…</p></div>`, 'mercado');
  const gondola = $('#gondola');
  let tudo;
  try { tudo = await placarBrasil(); } catch {
    if (gondola.isConnected) gondola.innerHTML = '<p class="aviso-mercado" role="status">Os votos não carregaram.</p><button data-acao="ranking">Tentar de novo</button>';
    return;
  }
  if (!gondola.isConnected) return;
  const etiqueta = i => {
    const { total, lideres, pct } = tudo[i], minha = lideres.includes(+escolhas[i]), n = minha ? +escolhas[i] : lideres[0];
    return `<li class="etiqueta">${disco(i, n)}<div><b>${ANOS[i]}</b>${textos(DO_ANO[i][n])}<p class="preco">${pct}<small>%</small></p>
      <p>de ${total.toLocaleString('pt-BR')} ${total === 1 ? 'voto' : 'votos'}${lideres.length === 2 ? `, empatada com ${esc(DO_ANO[i][lideres.find(x => x !== n)].t)}` : lideres.length > 2 ? `, empatada com mais ${lideres.length - 1}` : ''}</p>${minha ? '<span class="sua">Você salvou</span>' : ''}</div></li>`;
  };
  const com = meus.filter(i => tudo[i].total);
  const disputas = com.filter(i => tudo[i].total >= 10).sort((a, b) => tudo[a].folga - tudo[b].folga).slice(0, 3);
  const secao = (nome, itens) => itens.length ? `<section class="pagina"><h2>${nome}</h2><ul>${itens.map(etiqueta).join('')}</ul></section>` : '';
  gondola.innerHTML = `${com.length ? '' : '<p class="aviso-mercado">Seus votos entram na próxima contagem. Volte em uma hora.</p>'}
    ${com.length > 3 ? secao('As mais disputadas', disputas) : ''}${secao('Ano a ano', com)}
    ${faltam ? `<p class="aviso-mercado">${faltam === 1 ? 'Falta 1 ano' : `Faltam ${faltam} anos`} aqui. Cada um aparece depois que você vota nele.</p>` : ''}`;
}

/* ---------- Alma musical: cartaz de cartomante no poste ---------- */
const MINIMO_ALMA = 5;
const ESTILOS = {
  mpb: ['MPB', 'Você presta atenção na letra e explica para quem não pediu.'],
  rock: ['Rock', 'Você ainda acha que vai montar aquela banda.'],
  pop: ['Pop', 'Você sabe o refrão antes de saber o nome da música.'],
  pagode: ['Samba e pagode', 'Você batuca na mesa antes de a comida chegar.'],
  sertanejo: ['Sertanejo', 'Você sofre bonito e ainda pede mais uma.'],
  axe: ['Axé', 'Para você, o ano tem doze carnavais.'],
  funk: ['Funk', 'Você não chega na festa. A festa começa quando você chega.'],
  forro: ['Forró', 'Você chama para dançar primeiro e pergunta o nome depois.'],
  rap: ['Rap', 'Você decorou todas as letras, até as mais compridas.'],
  romantica: ['Música romântica', 'Você já mandou música no lugar de pedir desculpa.'],
  soul: ['Soul', 'Você faz a faxina de casa parecer pista de dança.'],
  reggae: ['Reggae', 'Você vai resolver isso amanhã, na praia.'],
  lambada: ['Lambada', 'Você vê espaço no chão e já quer rodar.']
};
const nomeDecada = d => `anos ${d < 2000 ? d % 100 : d}`;
const minhaAlma = () => calculaAlma(votados().map(i => [salva(escolhas, i), DO_ANO[i]]));
let fraseBrasil = '';

async function alma() {
  const { alma, decada, estilos } = minhaAlma(), [nome, frase] = ESTILOS[alma];
  fraseBrasil = '';
  mostra(`<article class="cartomante">
      <p>Vejo tudo. Pelas suas ${votados().length} músicas, a sua alma é</p>
      <h1>${nome} <span>dos ${nomeDecada(decada)}</span></h1>
      <p class="frase">${frase}</p>
      <p id="brasil"></p>
      <ul class="picote" aria-label="Estilos do seu álbum">${estilos.slice(0, 6).map(x => `<li><span><b>${x.pct}%</b> ${ESTILOS[x.e][0]}</span></li>`).join('')}</ul>
    </article>
    <div class="linha"><button class="cheio" data-acao="imagem">Compartilhar imagem</button><button data-acao="link">Desafiar um amigo</button><button data-acao="resultado">Ver meu álbum</button><button data-acao="inicio">Início</button></div>
    <p class="explica">A alma é o estilo que você puxou acima do normal, descontando o que mais aparece na lista. As tiras mostram o álbum como ele é.</p>`, 'poste');
  const lugar = $('#brasil');
  try {
    const tudo = await placarBrasil();
    // Ano com um voto só não diz nada sobre o Brasil.
    const vale = votados().filter(i => tudo[i].total > 1), junto = vale.filter(i => tudo[i].lideres.includes(+escolhas[i])).length;
    if (vale.length < MINIMO_ALMA || !lugar.isConnected) return;
    const contra = vale.length - junto;
    lugar.textContent = fraseBrasil = contra > junto ? `Você discorda do Brasil em ${contra} de ${vale.length} anos.` : `Você vai com o Brasil em ${junto} de ${vale.length} anos.`;
  } catch {}   // sem o placar, o cartaz só fica sem essa frase
}

const nomeFase = n => n === 2 ? 'Final' : n <= 4 ? 'Semifinal' : n <= 8 ? 'Quartas de final' : n <= 16 ? 'Oitavas de final' : `${n} na disputa`;

function mata() {
  guarda('mata', JSON.stringify(torneio));
  const { fila, passou, base } = torneio;
  if (fila.length === 1) return campea(base, fila[0]);
  const vivos = fila.length + passou.length * 2;   // quantas começaram esta fase
  const lado = i => { const m = salva(base, i); return `<li class="time">${disco(i, +base[i])}${textos(m)}<p class="artista">${m.ano}</p><button class="cheio" data-acao="vence" data-i="${i}" aria-label="${esc(m.t)} vence">Essa vence</button></li>`; };
  mostra(`<header class="placar"><h1>${nomeFase(vivos)}</h1><p>Duelo ${passou.length + 1} de ${Math.floor(vivos / 2)}</p><button data-acao="resultado">Sair</button></header>
    <ul class="duelo">${lado(fila[0])}<li class="xis" aria-hidden="true">X</li>${lado(fila[1])}</ul>`, 'campo');
}

function campea(base, i) {
  const m = salva(base, i);
  mostra(`<div class="campea">
      <div class="lambe">${disco(i, +base[i])}</div>
      <div class="muro-letra"><h1>${esc(m.t)}</h1><p>${esc(m.a)}, ${m.ano}. É a campeã!</p>
      <div class="linha"><button class="cheio" data-acao="imagem">Compartilhar imagem</button>
      <button data-acao="revanche">Jogar outra vez</button><button data-acao="resultado">Ver meu álbum</button></div></div></div>`, 'muro');
}

/* ---------- Compartilhar ---------- */
const meuLink = base => `${location.origin}${location.pathname}#s=${marca(base)}`;
const carregaImg = src => new Promise(ok => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });

async function fazImagem(base, i) {
  await Promise.all([document.fonts.load('80px "Barrio"'), document.fonts.load('700 40px "Barlow Semi Condensed"')]);
  const c = Object.assign(document.createElement('canvas'), { width: 1080, height: 1920 }), x = c.getContext('2d');
  x.fillStyle = '#f4f6f5'; x.fillRect(0, 0, 1080, 1920);
  x.fillStyle = '#1746a2'; x.fillRect(0, 1640, 1080, 280);
  x.fillStyle = '#ffcf00'; x.fillRect(0, 1610, 1080, 30);
  x.fillStyle = '#000'; x.textBaseline = 'top';
  const escreve = (txt, y, tam, cor, fonte = '"Barrio"') => {
    do x.font = `700 ${tam}px ${fonte}`; while (x.measureText(txt).width > 950 && --tam > 20);
    if (fonte === '"Barrio"') { x.fillStyle = '#ffcf00'; x.fillText(txt, 60 + tam * .05, y + tam * .05); }
    x.fillStyle = cor; x.fillText(txt, 60, y);
  };
  const texto = '"Barlow Semi Condensed"', m = i != null && salva(base, i);
  escreve(m ? m.t : 'Salva uma', 100, 230, '#d5202a');
  escreve(m ? `${m.a}, ${m.ano}` : 'Uma música do Brasil por ano.', 350, 58, '#1746a2', texto);
  escreve(m ? 'É a minha campeã do Brasil' : 'E você, salva quais?', 420, 58, '#1746a2', texto);
  escreve('Salva uma', 1700, 130, '#ffffff', texto);
  const ids = ANOS.map((_, k) => k).filter(k => salva(base, k));
  const col = ids.length > 56 ? 8 : ids.length > 30 ? 7 : ids.length > 12 ? 5 : ids.length > 4 ? 3 : 2;
  const lado = Math.min(960 / col, 1060 / Math.ceil(ids.length / col));
  const imgs = await Promise.all(ids.map(k => carregaImg(salva(base, k).capa)));
  ids.forEach((k, n) => {
    const px = 60 + n % col * lado, py = 520 + Math.floor(n / col) * lado, im = imgs[n];
    if (im) { const s = Math.min(im.width, im.height); x.drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, px, py, lado, lado); }
    else { x.fillStyle = '#000'; x.fillRect(px, py, lado, lado); }
    x.font = `700 ${lado * .24}px "Barlow Semi Condensed"`;
    const w = x.measureText(ANOS[k]).width + 12;
    x.fillStyle = '#000'; x.fillRect(px, py + lado * .76, w, lado * .24);
    x.fillStyle = '#fff'; x.fillText(ANOS[k], px + 6, py + lado * .77);
  });
  return new Promise(ok => c.toBlob(ok, 'image/png'));
}

async function fazAlma() {
  await Promise.all(['80px "Bungee"', '700 40px "Barlow Semi Condensed"'].map(f => document.fonts.load(f)));
  const { alma, decada, estilos } = minhaAlma(), [nome, frase] = ESTILOS[alma];
  const c = Object.assign(document.createElement('canvas'), { width: 1080, height: 1920 }), x = c.getContext('2d');
  x.fillStyle = '#8e9a9b'; x.fillRect(0, 0, 1080, 1920);
  x.fillStyle = '#ff6fae'; x.fillRect(60, 230, 960, 1130);
  x.fillStyle = '#000'; x.textBaseline = 'top';
  let y = 290;
  const texto = '"Barlow Semi Condensed"';
  const escreve = (txt, tam, fonte = texto, entre = 1.12) => {
    x.font = `${fonte === texto ? 700 : 400} ${tam}px ${fonte}`;
    // A palavra mais comprida manda no tamanho; o resto quebra em linhas.
    const larga = Math.max(...txt.split(' ').map(p => x.measureText(p).width));
    if (larga > 840) { tam *= 840 / larga; x.font = `${fonte === texto ? 700 : 400} ${tam}px ${fonte}`; }
    let linha = '';
    for (const p of txt.split(' ')) { if (linha && x.measureText(linha + ' ' + p).width > 840) { x.fillText(linha, 120, y); y += tam * entre; linha = p; } else linha = linha ? linha + ' ' + p : p; }
    x.fillText(linha, 120, y); y += tam * entre;
  };
  escreve('Vejo tudo. A minha alma musical é', 70); y += 26;
  escreve(nome, 180, '"Bungee"', .98); escreve(`dos ${nomeDecada(decada)}`, 96, '"Bungee"'); y += 34;
  escreve(frase, 70); y += 20;
  if (fraseBrasil) escreve(fraseBrasil.replace('Você discorda', 'Eu discordo').replace('Você vai', 'Eu vou'), 70);
  const tiras = estilos.slice(0, 6), w = 960 / tiras.length;
  tiras.forEach((s, i) => {
    x.save(); x.translate(60 + i * w + w / 2, 1372); x.rotate([.03, -.02, .04, -.03, .02, -.04][i]);
    x.fillStyle = '#ff6fae'; x.fillRect(-w / 2 + 5, 0, w - 10, 370);
    x.rotate(Math.PI / 2); x.fillStyle = '#000'; x.textBaseline = 'middle';
    x.font = `700 50px ${texto}`; x.fillText(`${s.pct}% ${ESTILOS[s.e][0]}`, 20, 0, 335); x.restore();
  });
  x.textAlign = 'center'; x.font = `700 54px ${texto}`; x.fillStyle = '#000'; x.fillText(`E a sua? ${location.host}`, 540, 1785, 960);
  return new Promise(ok => c.toBlob(ok, 'image/png'));
}

async function compartilhaImagem(botao) {
  const fim = torneio?.fila.length === 1 && $('.campea');
  const base = fim ? torneio.base : escolhas;
  botao.disabled = true;
  try {
    const arq = new File([await ($('.cartomante') ? fazAlma() : fazImagem(base, fim ? torneio.fila[0] : null))], 'salva-uma.png', { type: 'image/png' });
    const dados = { files: [arq], text: `Salvei uma música do Brasil por ano. Faz a sua: ${meuLink(base)}` };
    // No computador baixa direto: o painel de compartilhar do Windows raramente leva a imagem adiante.
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.(dados)) await navigator.share(dados);
    else {
      const url = URL.createObjectURL(arq);
      Object.assign(document.createElement('a'), { href: url, download: arq.name }).click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      avisa('Imagem baixada');
    }
  } catch (e) { if (e.name !== 'AbortError') avisa('A imagem não foi criada. Tente copiar o link.'); }
  botao.disabled = false;
}

/* ---------- Cliques ---------- */
const comecaMata = base => { torneio = { fila: embaralha(ANOS.map((_, i) => i).filter(i => base[i] !== '-')), passou: [], base }; mata(); };

const acoes = {
  previa: d => tocaPrevia(DO_ANO[d.dataset.i][d.dataset.n], d),
  ano: d => +d.dataset.i < ANOS.length ? jogo(+d.dataset.i) : fim(),
  pular: d => { const i = +(d.dataset.i ?? $('#pula-ano').value); comecaEm(i); jogo(i); },
  antigos: () => { comecaEm(0); acoes.continuar(); },
  // Vai para o primeiro ano que o amigo jogou e a pessoa ainda não, para ter o que comparar.
  desafio: () => {
    const i = [...amigo].findIndex((c, k) => c !== '-' && escolhas[k] === '-');
    if (i < 0) return combina();
    history.replaceState(null, '', location.pathname);
    if (i < comeco || !quantas(escolhas)) comecaEm(i);
    jogo(i);
  },
  combina: () => combina(),
  ranking: () => ranking(),
  alma: () => alma(),
  albumAmigo: () => resultado(amigo, true),
  todas: () => { show.cartas.forEach(c => c.classList.add('visto')); encerraShow(); },
  salvar: d => {
    // O voto não muda na mesma partida, para ninguém ir com a maioria. Também ignora o clique que sobrou de quem estava passando as músicas depressa.
    if (escolhas[atual] !== '-' || Date.now() - fimDoShow < 600) return;
    escolhas = trocaEscolha(escolhas, atual, d.dataset.n);
    guarda('escolhas', marca(escolhas));
    jogo(atual, true);
  },
  continuar: () => { history.replaceState(null, '', location.pathname); const i = proximoVazio(); i < 0 ? fim() : jogo(i); },
  inicio: () => { history.replaceState(null, '', location.pathname); inicio(); },
  resultado: () => resultado(),
  zerar: () => { if (confirm(`Apagar suas ${quantas(escolhas)} escolhas e começar de novo? Seus votos novos substituem os antigos.`)) { escolhas = VAZIO; guarda('escolhas', marca(escolhas)); guarda('mata', ''); comecaEm(0); inicio(); } },
  mata: d => {
    const base = d.dataset.amigo ? amigo : escolhas;
    let velho = null;
    try { velho = JSON.parse(le('mata')); } catch {}
    // Retoma a chave interrompida, desde que as escolhas sejam as mesmas.
    if (velho?.base === base && velho.fila.length > 1) { torneio = velho; mata(); } else comecaMata(base);
  },
  revanche: () => comecaMata(torneio.base),
  vence: d => { torneio = { ...venceDuelo(torneio, +d.dataset.i), base: torneio.base }; mata(); },
  imagem: compartilhaImagem,
  link: async () => {
    const url = meuLink(escolhas);
    try {
      if (matchMedia('(pointer: coarse)').matches && navigator.share) return await navigator.share({ text: 'Salvei uma música do Brasil por ano. Salva as suas e vê se a gente combina:', url });
      await navigator.clipboard.writeText(url);
      avisa('Link copiado. Mande para um amigo comparar com você.');
    } catch (e) { if (e.name !== 'AbortError') prompt('Copie o link:', url); }
  }
};
document.addEventListener('click', e => {
  if (show && !e.target.closest('[data-acao=todas]')) return proxima();
  const d = e.target.closest('[data-acao]'); if (d) acoes[d.dataset.acao](d);
});
document.addEventListener('keydown', e => {
  if (!show) return;
  if (e.key === 'Escape') acoes.todas();
  else if (e.key === 'ArrowRight') proxima();
});
document.addEventListener('change', e => { if (e.target.id === 'ir-ano') jogo(+e.target.value); });
window.addEventListener('hashchange', () => location.reload());

chegou ? (daParaComparar() ? combina() : resultado(amigo, true)) : inicio();
