# 01 — Produto e requisitos funcionais

## Visão

O Project Milhas reúne dados sobre voos, preços, campanhas de fidelidade, carteiras, viagens desejadas e alertas. Seu valor é ajudar usuários comuns a decidir quando comprar, quanto gastar e quais pontos usar. Uso inicial privado/familiar, BRL e pt-BR, com cobertura de destinos nacionais e internacionais saindo de aeroportos configuráveis.

Metas: encontrar uma oportunidade relevante em segundos, comparar alternativas equivalentes, agir pelo site oficial e reduzir pesquisas repetitivas. O produto deve permanecer útil com fontes externas indisponíveis.

## Navegação e jornadas

| Área | Rota sugerida | Ação principal |
| --- | --- | --- |
| Início | / | Descobrir oportunidades relevantes |
| Buscar | /buscar | Buscar e comparar cotações |
| Explorar | /buscar/explorar | Encontrar destinos flexíveis e oportunidades por orçamento |
| Promoções | /promocoes | Ver todas as promoções de passagens |
| Milhas | /milhas | Encontrar campanhas de pontos e simular benefício |
| Minha família | /familia | Gerenciar perfis, viagens, carteiras, alertas e preferências |
| Detalhes | /oferta/:id | Entender condições e abrir origem |
| Viagem | /viagem/:id | Acompanhar alternativas e compartilhar decisão |
| Operação | /configuracoes/fontes | Administrar fontes, saúde, quotas e revisão |

### Início

Busca em destaque, até três oportunidades personalizadas com motivo concreto, viagens acompanhadas, campanhas próximas de encerrar e pontos a vencer. Oferta expirada não ocupa espaço de promoção ativa. Quando vazio, instruir a criar viagem ou configurar fontes.

### Busca em dinheiro e pontos

- Aeroportos, cidades, regiões e destino flexível. Suportar aeroportos alternativos explícitos. Origem configurável. Autocomplete local com fonte e licença registradas.
- Só ida, ida e volta, datas fixas ou intervalos, duração mínima/máxima, cabine, passageiros por faixa (adultos/crianças/bebês), bagagens, escalas, preço, horários e companhias/programas. Incluir seleção opcional de aeroportos próximos.
- Mostrar capacidades de cada fonte: datas, número de passageiros, cabine, bagagem, calendário, multi-aeroporto, taxa, moeda, resultados em tempo real/cache. Não fingir que uma fonte aplica filtros que desconhece.
- Abas de resultados dinheiro, milhas, comparação unificada; ordenação Melhor para a família, Menor desembolso, Mais rápido e por preço/pontos quando adequado. Filtrar localmente apenas campos conhecidos. Mostrar opções com dados incompletos separadamente.
- Mostrar companhia operadora, vendedor/programa, horários locais, aeroportos, duração, escalas, bagagem, preço e taxas por pessoa ou total, disponibilidade para o grupo, fonte e hora da cotação. Identificar conexões por conta própria e troca de aeroporto.
- Ida e volta: selecionar itinerário completo. Uma cotação de ida isolada não é preço total confirmado. Não somar trechos como reserva conjunta se a fonte não confirmar essa condição.
- Quando não houver integração de milhas, abrir pesquisa externa por programa com parâmetros suportados ou cópia de origem/destino/datas. O usuário pode registrar pontos, taxas, passageiros e itinerário com poucos campos. Incluir resultado importado no comparador.
- Histórico de buscas, favoritar oferta e criar alerta a partir dos parâmetros. Calendário de preços apenas para datas sustentadas pela fonte; lacunas sinalizadas. Explorar qualquer lugar por região, duração, orçamento e origem; lista primeiro, mapa opcional com licença e custos verificados.

### Promoções de passagens

Padrão **Todas**, sem filtro de destino. Exibir todas as campanhas ativas conhecidas acessíveis ao titular, inclusive ofertas que não correspondam às preferências. Abas Para mim, Salvas e Encerradas. Filtros de origem, cidade/país/região de destino, período de viagem, só ida/volta, preço, milhas, companhia, agência/vendedor, validade, tipo de desconto e atualização. Exibir contagem, limpar filtros e preservar seleção ao voltar.

Distinguir anúncio oficial, oferta editorial, cotação observada, alerta de preço e cupom. Um anúncio amplo pode aparecer em “pode se aplicar”, mas não como tarifa confirmada de um destino. Ofertas sem prazo ficam com validade não informada/revisão; vencidas saem das ativas. Ofertas sem data de voo ficam em campanhas gerais. Permitir cadastrar manualmente um link ou texto, editar campos e salvar. A página de oferta contém evidência/resumo de regras, datas, fonte, CTA externo, comparação ou simulador quando aplicável.

### Milhas

Taxonomia mínima:

| Categoria | Campos importantes |
| --- | --- |
| Transferência bonificada | Origem, destino, paridade, faixas de bônus, cadastro, mínimos e múltiplos, teto, validade, crédito e exclusões |
| Compra de milhas/pontos | Programa, quantidade, preço final, desconto/bônus e elegibilidade |
| Clube | Adesão/upgrade/renovação, carência, mensalidade, parcelas, pontos, bônus e custo total obrigatório |
| Acúmulo em compras | Loja, pontos por real/dólar, vendedor, link obrigatório, frete, exclusões, limite e crédito |
| Resgate/emissão | Programa, rotas/datas, desconto em milhas ou dinheiro, reembolso de pontos, taxas e disponibilidade |
| Ajustes de saldo | Renovação, reativação, transferência entre titulares e taxas aplicáveis |
| Parceiros | Benefícios de cartões (sem coletar número/cartão), hotéis, locadoras, serviços, cashback ligado a viagens e fidelidade |

Filtros por tipo, programa, parceiro, bônus efetivo no perfil, valor do milheiro, requisito de clube/banco, validade e cadastro obrigatório. Mostrar simulador contextual por categoria e histórico das campanhas conhecidas. Categorias opcionais podem ficar em filtros avançados para evitar excesso de conteúdo.

### Família e viagens

- Acesso por convite, membros com perfil, aeroportos, programas, bancos/parceiros, clube/categoria e preferências de alertas. Cada titular mantém visibilidade sobre campanhas privadas e seus saldos.
- Carteira manual com saldos, lotes, vencimento, data da última atualização, avaliação por milheiro e custo histórico opcional. Não coletar CPF, credenciais de programas ou cartões.
- Viagens: nome, participantes, origem/destino, período, orçamento total, bagagem, condições, estado planejada/reservada/concluída/cancelada, shortlist, notas/votos. Permitir membros compartilharem a capacidade de emitir uma viagem sem revelar saldo integral. Não presumir que saldos de pessoas distintas são fungíveis.
- Marcar campanha salva/cadastro realizado/transferência efetuada manualmente. Acompanhar crédito esperado e expiração. Marcar como reservado pausa alertas daquela viagem.
- Usuário pode criar alertas para qualquer cidade, região, destino ou programa, preço máximo em dinheiro/pontos, bônus mínimo efetivo, custo do milheiro, lojas favoritas e disponibilidade mínima de assentos. Todos os filtros opcionais; avisos gerais configuráveis por categoria.

### Estado das integrações

Diferenciar “sem ofertas”, “dados em cache”, “consulta não realizada”, “fonte desconectada”, “quota esgotada”, “consulta em andamento”, “resultado incompleto” e “erro”. O painel do administrador mostra canal, estado, próxima coleta, última execução bem-sucedida, erros recentes, limites e revisão de extrações. A interface não apresenta placeholder de preço para uma busca sem dados.

## Fora do escopo inicial

Venda/emissão próprias; automatizar compra, transferências ou login nos programas; sincronização bancária; scraping amplo de mercado; copiar grupos privados; previsão exata de preços; aplicativo nativo; reservas de hotéis e locadoras completas; IA paga obrigatória. Evoluir depois da utilização familiar real.
