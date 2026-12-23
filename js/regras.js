// As escolhas são um texto com um caractere por ano: 0 a 9 = posição da música na lista do ano, "-" = sem escolha.
// Mudar a ordem das músicas em lista.txt muda o significado dos links já compartilhados.
const validaEscolhas = (s, anos) => new RegExp(`^[0-9-]{${anos}}$`).test(s || '') ? s : null;

const trocaEscolha = (s, i, c) => s.slice(0, i) + c + s.slice(i + 1);

function embaralha(lista) {
  const l = [...lista];
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  return l;
}

// Mata-mata: fila = quem ainda joga nesta fase, passou = quem já venceu. Número ímpar: o último passa direto.
function venceDuelo({ fila, passou }, vencedor) {
  fila = fila.slice(2);
  passou = [...passou, vencedor];
  if (fila.length === 1) { passou.push(fila[0]); fila = []; }
  return fila.length ? { fila, passou } : { fila: passou, passou: [] };
}

// Compara só os anos em que os dois escolheram.
function comparaAlbuns(a, b) {
  const juntos = [...a].map((_, i) => i).filter(i => a[i] !== '-' && b[i] !== '-');
  const iguais = juntos.filter(i => a[i] === b[i]);
  return { juntos, iguais, pct: juntos.length ? Math.round(iguais.length / juntos.length * 100) : 0 };
}
