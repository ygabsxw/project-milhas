# 02 — Design, experiência e interface

## Direção

O aplicativo deve parecer um produto de viagens premium, calmo, rápido e acessível, com identidade própria. Use referências de qualidade de aplicativos modernos de viagens e interfaces móveis bem cuidadas para inspirar clareza e acabamento. Desenvolva uma identidade original, sem reproduzir a interface de um produto proprietário.

O Codex deve tomar as decisões visuais de tipografia, paleta, composição, iconografia, componentes e movimento. Proponha e implemente um sistema coerente antes de proliferar telas. Não use uma estética genérica de painel corporativo. A função principal é proporcionar decisões rápidas; carregamento, estados vazios, filtros e detalhes precisam receber o mesmo cuidado visual que o início.

## Princípios de experiência

- Prioridade visual: destino, preço total, disponibilidade, benefício aplicável e prazo. Detalhes técnicos em expansão contextual.
- Formatação pt-BR, milhas/pontos separados de reais, totais por pessoa e família com rótulo. Nunca mostrar um número sem unidade ou indicar economia sem referência.
- Ações previsíveis: Buscar, Criar alerta, Salvar, Comparar, Ver oferta, Simular. Uma ação primária por contexto.
- Oportunidades quentes devem se destacar por relevância e prazo, sem excesso de badges, contadores artificiais ou notificações agressivas.
- Mobile-first, navegação inferior com as cinco áreas principais. Desktop com navegação lateral ou superior conforme o design final. Não depender de hover. Filtros avançados em painel/modal acessível no celular, controles rápidos visíveis.
- Acessibilidade: contraste AA, foco visível, labels e nomes acessíveis, áreas de toque adequadas, navegação por teclado, alternativas a cor para indicar estados, redução de movimento, suporte a zoom.
- Fotos de destinos, se usadas, devem ter licença adequada, carregar sob demanda e ajudar a reconhecer destinos. Evite hero enorme, ilustrações repetidas e bibliotecas pesadas. Ofertas e regulamentos exigem precisão.
- Use componentes reutilizáveis e tokens de tema. Tema escuro pode ser implementado se mantiver qualidade, priorizando inicialmente um tema completo e legível.

## Composição funcional das telas

### Início
Cabeçalho discreto com acesso às configurações, saudação apenas se útil, busca de rota com datas e passageiros. Abaixo, oportunidades relevantes, viagens ativas e prazos. O card de viagem mostra opção em dinheiro, em pontos (se houver), última atualização e ação para comparar. Priorize o que cabe em uma tela.

### Buscar e explorar
Busca editável no topo, filtros em chips com remoção imediata e filtros avançados recolhidos. Estado de progresso de provedores independente. Mostre se a busca consumirá chamadas adicionais (datas flexíveis ou retorno). Resultados em lista; no desktop, filtros e lista lado a lado quando houver espaço. Para exploração, use cartões de destino com intervalo de viagem e origem. Calendário legível com legenda, células indisponíveis e possibilidade de selecionar data.

Cada cartão de voo mostra horário e aeroporto, duração, escalas, operadora, bagagem, preço/total e fonte. Uma expansão mostra trechos e condições. A comparação lado a lado destaca diferenças e informa campos ausentes. Para milhas, mostrar valor equivalente apenas quando existir avaliação de pontos válida.

### Promoções
Padrão Todas. Cabeçalho com busca de destino e chips de categorias. Filtros completos em painel. Cartões compactos com destino, origem, preço ou condição, validade, vendedor, atualização e ação de abrir. Uma campanha sem destino definido usa título geral. Separação visual entre ofertas para rota escolhida e campanhas de aplicação incerta. Encerradas ficam em aba própria. O feed não depende da disponibilidade da API de pesquisa de voos.

### Milhas
Destaque para transferências elegíveis e compra de pontos com custo efetivo. Filtros de programa e tipo. Cards de transferência apresentam origem → destino, bônus aplicável (quando conhecido), benefício “até” quando genérico, regras críticas e expiração. Simuladores incorporados ao detalhe com entrada de quantidade ou preço, pontos recebidos e custo. Debaixo, histórico e comparação com referência observada.

### Família
Viagens, alertas e carteira como subabas. Mostre totais individuais por programa, vencimentos e custos configuráveis. Não mostre soma entre programas como saldo utilizável. Convites e privacidade em configurações. Viagem compartilhada abre shortlist com comparação de custo, duração e disponibilidade, notas e decisão de compra.

### Operação
Visível apenas ao administrador. Exibir estado das fontes, último sucesso, erro/ação de recuperação, quota consumida e restante, próximos agendamentos, fila de revisão e opção de ativar/desativar conectores. Configuração de integração não precisa ocupar a rotina do viajante. Chaves não voltam ao navegador depois de gravadas.

## Estados e mensagens

| Estado | Apresentação |
| --- | --- |
| Carregando | Skeleton no componente envolvido ou progresso por provedor |
| Sem consultas | Explicar como buscar ou adicionar cotação |
| Sem resultados | Alterar datas, destino, filtros ou abrir fonte externa |
| Fonte indisponível | Indicar qual, oferecer retry responsável ou link externo |
| Sem API de milhas | Mostrar busca externa, alertas e registro de cotação |
| Quota atingida | Informar período de renovação e alternativas gratuitas |
| Campanha anunciada | Rótulo com fonte, ainda sem confirmar itinerário |
| Cotação observada | Horário, passageiros, fonte, sem garantia de reserva |
| Informação desconhecida | “A confirmar”, com impacto no cálculo |
| Expirada | Desativar CTA de participação, mostrar histórico |

## Revisão de qualidade

Implemente primeiro fluxos reais, mas avalie a interface em tamanhos de referência como 390×844, 768×1024 e 1440×900. Verifique busca completa, filtros sem overflow, leitura de preços, navegação, retorno de detalhe, alerta, simulador, estados vazios, modo demo e erros. Ajuste o design após visualizar o resultado, com foco em clareza, composição e consistência. Use imagens apenas quando contribuírem para a experiência.
