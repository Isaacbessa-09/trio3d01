// Valor guardado no navegador (localStorage) com aviso para quem estiver ouvindo.
// Usado no carrinho e na conta do cliente. Sincroniza entre abas.

export function criarArmazem(chave, inicial) {
  let valor = inicial;
  try {
    const bruto = localStorage.getItem(chave);
    if (bruto) valor = JSON.parse(bruto);
  } catch {
    /* navegador sem armazenamento: segue com o valor inicial */
  }
  const ouvintes = new Set();

  window.addEventListener("storage", (e) => {
    if (e.key !== chave) return;
    try {
      valor = e.newValue ? JSON.parse(e.newValue) : inicial;
    } catch {
      valor = inicial;
    }
    ouvintes.forEach((o) => o(valor));
  });

  return {
    obter: () => valor,
    definir(novo) {
      valor = typeof novo === "function" ? novo(valor) : novo;
      try {
        localStorage.setItem(chave, JSON.stringify(valor));
      } catch {
        /* ignora */
      }
      ouvintes.forEach((o) => o(valor));
    },
    ouvir(fn) {
      ouvintes.add(fn);
      return () => ouvintes.delete(fn);
    },
  };
}
