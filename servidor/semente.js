import { FIXOS_PADRAO } from "../public/js/comum/precificacao.js";
// Dados iniciais. Tudo que começa com "demo-" pode ser apagado em Configurações > Dados de exemplo.
const categorias = [
    { id: "casa", nome: "Casa & Decoração", descricao: "Vasos, luminárias e peças que deixam a casa com a sua cara.", ordem: 1 },
    { id: "organizacao", nome: "Organização", descricao: "Tudo no lugar, do jeito certo.", ordem: 2 },
    { id: "escritorio", nome: "Escritório & Setup", descricao: "Suportes e acessórios para a mesa de trabalho.", ordem: 3 },
    { id: "geek", nome: "Geek & Colecionáveis", descricao: "Para quem coleciona, joga e cria.", ordem: 4 },
    { id: "pecas", nome: "Peças & Reposição", descricao: "Peças técnicas sob medida para consertar e adaptar.", ordem: 5 },
    { id: "presentes", nome: "Presentes", descricao: "Lembranças personalizadas para datas especiais.", ordem: 6 },
];
const base = [
    {
        nome: "Vaso Espiral Twist",
        categoriaId: "casa",
        arquivo: "vaso-espiral",
        resumo: "Hexágono torcido em PLA seda azul, com brilho metálico.",
        descricao: "Vaso decorativo com seção hexagonal que gira 120° do pé à boca. Impresso em PLA seda, com acabamento que reflete a luz como metal. Ideal para flores secas e arranjos.",
        preco: 69.9,
        custo: 21.4,
        dimensoes: { largura: 12, altura: 22, profundidade: 12 },
        material: "PLA Silk",
        cores: ["Azul elétrico", "Prata", "Preto"],
        prazoDias: 3,
        destaque: true,
    },
    {
        nome: "Luminária Onda",
        categoriaId: "casa",
        arquivo: "luminaria-onda",
        resumo: "Cúpula ondulada que espalha a luz em faixas suaves.",
        descricao: "Cúpula com 12 ondas verticais que criam um desenho de luz e sombra na parede. Acompanha base para lâmpada LED E27 (lâmpada não inclusa).",
        preco: 129.9,
        custo: 44.8,
        dimensoes: { largura: 18, altura: 24, profundidade: 18 },
        material: "PLA",
        cores: ["Branco", "Areia", "Azul"],
        prazoDias: 4,
        destaque: true,
    },
    {
        nome: "Cachepô Facetado",
        categoriaId: "casa",
        arquivo: "cachepo-facetado",
        resumo: "Estilo low-poly para suculentas e plantas pequenas.",
        descricao: "Cachepô de oito faces com recorte geométrico. Cabe vaso de até 9 cm. Tem furo de drenagem opcional (avise no pedido).",
        preco: 49.9,
        custo: 14.2,
        dimensoes: { largura: 13, altura: 11, profundidade: 13 },
        material: "PETG",
        cores: ["Branco", "Cinza", "Verde musgo"],
        prazoDias: 2,
        destaque: false,
    },
    {
        nome: "Porta-Canetas Colmeia",
        categoriaId: "escritorio",
        arquivo: "porta-canetas-colmeia",
        resumo: "Três hexágonos em alturas diferentes.",
        descricao: "Organizador de mesa com três compartimentos hexagonais de alturas diferentes, para canetas, pincéis e réguas.",
        preco: 34.9,
        custo: 9.6,
        dimensoes: { largura: 14, altura: 12, profundidade: 10 },
        material: "PLA",
        cores: ["Preto", "Branco", "Azul"],
        prazoDias: 2,
        destaque: true,
    },
    {
        nome: "Suporte de Celular Inclinado",
        categoriaId: "escritorio",
        arquivo: "suporte-celular",
        resumo: "Ângulo de 65° para chamadas e vídeos.",
        descricao: "Suporte firme com ângulo de leitura confortável e passagem para o cabo do carregador. Serve em celulares de até 8 mm de espessura com capinha.",
        preco: 29.9,
        custo: 7.9,
        dimensoes: { largura: 8, altura: 11, profundidade: 9 },
        material: "PETG",
        cores: ["Preto", "Branco", "Prata"],
        prazoDias: 2,
        destaque: false,
    },
    {
        nome: "Organizador Hex Modular",
        categoriaId: "organizacao",
        arquivo: "organizador-hex",
        resumo: "Módulos que se encaixam lado a lado.",
        descricao: "Caixa hexagonal modular para gavetas, bancadas e estantes. Compre vários e monte uma colmeia no tamanho que precisar.",
        preco: 24.9,
        custo: 6.8,
        dimensoes: { largura: 10, altura: 6, profundidade: 9 },
        material: "PLA",
        cores: ["Branco", "Preto", "Azul", "Cinza"],
        prazoDias: 2,
        destaque: false,
    },
    {
        nome: "Porta-Copos Hexagonal",
        categoriaId: "casa",
        arquivo: "porta-copos",
        resumo: "Kit com 4 bolachas e suporte.",
        descricao: "Quatro porta-copos hexagonais com relevo antiderrapante e um suporte para guardar. Resistente a bebidas quentes até 70 °C.",
        preco: 39.9,
        custo: 11.3,
        dimensoes: { largura: 10, altura: 5, profundidade: 10 },
        material: "PETG",
        cores: ["Preto", "Branco", "Azul"],
        prazoDias: 3,
        destaque: false,
    },
    {
        nome: "Escultura Nó Infinito",
        categoriaId: "geek",
        arquivo: "no-infinito",
        resumo: "Peça matemática em prata metálico.",
        descricao: "Escultura de nó toroidal, aquele tipo de peça que só a impressão 3D consegue fazer. Acabamento prata com lixamento e verniz.",
        preco: 89.9,
        custo: 26.5,
        dimensoes: { largura: 14, altura: 14, profundidade: 6 },
        material: "PLA Silk",
        cores: ["Prata", "Azul elétrico", "Dourado"],
        prazoDias: 4,
        destaque: true,
    },
    {
        nome: "Dado D20 Gigante",
        categoriaId: "geek",
        arquivo: "dado-d20",
        resumo: "Para a mesa de RPG ou para a estante.",
        descricao: "Dado de 20 faces em tamanho gigante, com faces lisas para pintura ou com números em baixo relevo (peça no orçamento).",
        preco: 44.9,
        custo: 12.1,
        dimensoes: { largura: 8, altura: 8, profundidade: 8 },
        material: "PLA",
        cores: ["Azul", "Vermelho", "Preto", "Branco"],
        prazoDias: 2,
        destaque: true,
    },
    {
        nome: "Engrenagem de Reposição",
        categoriaId: "pecas",
        arquivo: "engrenagem",
        resumo: "Reproduzimos a peça quebrada sob medida.",
        descricao: "Engrenagem de 24 dentes em nylon ou PETG. Mande a peça antiga ou as medidas que a gente reproduz. Preço de referência para módulo 1,5.",
        preco: 19.9,
        custo: 5.2,
        dimensoes: { largura: 6, altura: 1, profundidade: 6 },
        material: "PETG",
        cores: ["Preto", "Branco"],
        prazoDias: 2,
        destaque: false,
    },
    {
        nome: "Chaveiro Personalizado",
        categoriaId: "presentes",
        arquivo: "chaveiro",
        resumo: "Com nome, logo ou frase. Mínimo de 10 unidades.",
        descricao: "Chaveiro com moldura em relevo e argola. Personalize com nome, logo da sua empresa ou data especial. Ótimo para brindes e lembrancinhas.",
        preco: 12.9,
        custo: 3.1,
        dimensoes: { largura: 6, altura: 4, profundidade: 0.6 },
        material: "PLA",
        cores: ["Azul", "Preto", "Branco", "Prata"],
        prazoDias: 5,
        destaque: false,
    },
];
function produtos(agora) {
    return base.map((b, i) => ({
        id: `p${String(i + 1).padStart(3, "0")}`,
        slug: b.arquivo,
        nome: b.nome,
        categoriaId: b.categoriaId,
        resumo: b.resumo,
        descricao: b.descricao,
        preco: b.preco,
        precoLojista: Math.round(b.preco * 0.75 * 10) / 10,
        custo: b.custo,
        imagens: [`/demo/${b.arquivo}.webp`],
        fotosAngulos: [],
        modelo3d: `/modelos/${b.arquivo}.glb`,
        modeloStatus: "pronto",
        modeloTarefa: "",
        modeloErro: "",
        dimensoes: b.dimensoes,
        material: b.material,
        cores: b.cores,
        prazoDias: b.prazoDias,
        destaque: b.destaque,
        ativo: true,
        criadoEm: agora,
    }));
}
// Exemplo de movimento financeiro e pedidos, para o painel não abrir vazio.
function demo(prods) {
    const nomes = [
        ["47991234567", "Mariana Costa", "Rua XV de Novembro", "1200", "Centro", "Blumenau", "SC", "89010-001"],
        ["47988776655", "Rafael Souza", "Rua das Palmeiras", "85", "Itoupava Norte", "Blumenau", "SC", "89053-000"],
        ["85999887766", "Juliana Alves", "Av. Beira Mar", "3000", "Meireles", "Fortaleza", "CE", "60165-121"],
        ["47996543210", "Carlos Henrique", "Rua Bahia", "410", "Salto", "Blumenau", "SC", "89031-001"],
        ["85988112233", "Patrícia Lima", "Rua Tibúrcio Cavalcante", "77", "Aldeota", "Fortaleza", "CE", "60125-100"],
    ];
    const clientes = [];
    const pedidos = [];
    const hoje = new Date();
    let numero = 1000;
    const status = ["entregue", "entregue", "entregue", "pronto", "producao", "confirmado", "entregue", "novo"];
    nomes.forEach(([tel, nome, rua, num, bairro, cidade, uf, cep], ci) => {
        const endereco = { cep, rua, numero: num, complemento: "", bairro, cidade, uf };
        const criado = new Date(hoje.getFullYear(), hoje.getMonth() - 5 + ci, 3 + ci).toISOString();
        clientes.push({ telefone: tel, nome, endereco, criadoEm: criado, atualizadoEm: criado, anotacoes: "" });
    });
    // 26 pedidos espalhados nos últimos 6 meses
    for (let i = 0; i < 26; i++) {
        const c = clientes[(i * 3) % clientes.length];
        const diasAtras = Math.round(175 - i * 6.7);
        const quando = new Date(hoje.getTime() - diasAtras * 86400000);
        const p1 = prods[(i * 5) % prods.length];
        const p2 = prods[(i * 7 + 3) % prods.length];
        const itens = [
            { produtoId: p1.id, nome: p1.nome, preco: p1.preco, custo: p1.custo, quantidade: 1 + (i % 3), cor: p1.cores[0] },
            ...(i % 2 ? [{ produtoId: p2.id, nome: p2.nome, preco: p2.preco, custo: p2.custo, quantidade: 1, cor: p2.cores[0] }] : []),
        ];
        const total = itens.reduce((s, it) => s + it.preco * it.quantidade, 0);
        const custoTotal = itens.reduce((s, it) => s + it.custo * it.quantidade, 0);
        const st = i >= 22 ? status[i - 18] : "entregue";
        numero++;
        pedidos.push({
            id: `demo-ped-${numero}`,
            numero,
            clienteTelefone: c.telefone,
            clienteNome: c.nome,
            endereco: c.endereco,
            itens,
            total: Math.round(total * 100) / 100,
            custoTotal: Math.round(custoTotal * 100) / 100,
            observacoes: "",
            status: st,
            visto: true,
            criadoEm: quando.toISOString(),
            atualizadoEm: quando.toISOString(),
        });
    }
    const mes = (m, d) => {
        const x = new Date(hoje.getFullYear(), hoje.getMonth() - m, d);
        return x.toISOString().slice(0, 10);
    };
    const movimentos = [
        { id: "demo-mov-2", tipo: "investimento", descricao: "Segunda impressora", valor: 3200, data: mes(4, 10), criadoEm: hoje.toISOString() },
        { id: "demo-mov-3", tipo: "despesa", descricao: "Filamentos (10 rolos)", valor: 980, data: mes(3, 5), criadoEm: hoje.toISOString() },
        { id: "demo-mov-4", tipo: "despesa", descricao: "Embalagens e etiquetas", valor: 160, data: mes(2, 12), criadoEm: hoje.toISOString() },
        { id: "demo-mov-5", tipo: "investimento", descricao: "Kit de bicos e mesa PEI", valor: 420, data: mes(1, 8), criadoEm: hoje.toISOString() },
        { id: "demo-mov-6", tipo: "entrada", descricao: "Venda em feira de artesanato", valor: 540, data: mes(1, 20), criadoEm: hoje.toISOString() },
        { id: "demo-mov-7", tipo: "despesa", descricao: "Anúncio no Instagram", valor: 150, data: mes(0, 3), criadoEm: hoje.toISOString() },
    ];
    return { clientes, pedidos, movimentos, ultimoNumero: numero };
}
export function criarBancoInicial() {
    const agora = new Date().toISOString();
    const prods = produtos(agora);
    const d = demo(prods);
    return {
        versao: 1,
        config: {
            whatsappPadrao: "47997192196",
            whatsappPersonalizados: "85999022059",
            instagram: "trio3d.br",
            valoresFixos: { ...FIXOS_PADRAO },
        },
        categorias,
        produtos: prods,
        clientes: d.clientes,
        pedidos: d.pedidos,
        orcamentos: [],
        movimentos: d.movimentos,
        precificacoes: [],
        usuarios: [],
        links: [],
        contadores: { pedido: d.ultimoNumero, orcamento: 100 },
    };
}
