// Estado da loja guardado no navegador: carrinho e conta do cliente.
import { criarArmazem } from "../ui/armazem.js";

export const carrinho = criarArmazem("trio3d:carrinho", []);
export const conta = criarArmazem("trio3d:conta", null);

/** Mesmo produto com cor ou personalização diferente vira outra linha do carrinho. */
const mesmaLinha = (x, produtoId, cor, personalizacao) => x.produtoId === produtoId && x.cor === cor && (x.personalizacao ?? "") === personalizacao;

export function adicionarAoCarrinho(produtoId, cor, quantidade = 1, personalizacao = "") {
  const pers = String(personalizacao ?? "").trim().slice(0, 400);
  carrinho.definir((itens) => {
    const i = itens.findIndex((x) => mesmaLinha(x, produtoId, cor, pers));
    if (i >= 0) return itens.map((x, k) => (k === i ? { ...x, quantidade: Math.min(999, x.quantidade + quantidade) } : x));
    return [...itens, { produtoId, cor, quantidade, ...(pers ? { personalizacao: pers } : {}) }];
  });
}

/** Muda a quantidade da linha `indice` do carrinho (0 ou menos tira a linha). */
export function mudarQuantidade(indice, quantidade) {
  carrinho.definir((itens) =>
    quantidade <= 0 ? itens.filter((_, k) => k !== indice) : itens.map((x, k) => (k === indice ? { ...x, quantidade: Math.min(999, quantidade) } : x)),
  );
}

/** Quando a loja é aberta por um link de catálogo (/l/codigo), o pedido leva o código junto. */
export const contexto = { link: "" };

export const ENDERECO_VAZIO = { cep: "", rua: "", numero: "", complemento: "", bairro: "", cidade: "", uf: "" };

/** Catálogo carregado do servidor (preenchido em app.js). */
export const catalogo = { produtos: [], categorias: [], contato: null, mapa: new Map(), nomeCategoria: new Map() };
