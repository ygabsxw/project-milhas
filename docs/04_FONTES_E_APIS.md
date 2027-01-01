# 04 — Fontes, APIs, limites e validação

## Política de integração

Este documento parte da pesquisa de 01/01/2027. Não interpretar preços, limites ou endpoints como garantia atual. Verificar documentação e condições da própria fonte antes de implementar o adaptador. Não usar APIs internas descobertas por engenharia reversa, sessões pessoais compartilhadas, evasão de CAPTCHA ou bloqueios. Priorizar dados oficiais, integrações permitidas, alertas e informações fornecidas pelo usuário.

Uma fonte necessita de registro com domínio, canal, capacidades confirmadas, autenticação, licença/termos, escopo de uso familiar, limites, política de cache/retenção, condições de redistribuição, exemplos sanitizados, horário de validação, erro esperado e responsável. Estados: candidata, avaliada, implementada, configurada, validada, pausada. São estados diferentes; só habilitar coleta automática após autorização e configuração aplicáveis.

## Provedores de passagem em reais

| Provedor | Caminho | Limite conhecido na pesquisa | Decisão |
| --- | --- | --- | --- |
| [SerpApi](https://serpapi.com/pricing) | API de terceiros para resultados Google Voos | Free com 250 buscas/mês e 50/h anunciadas | Adaptador sob demanda, inativo até configuração e validação da conta |
| [Google Flights](https://support.google.com/travel/answer/6235879?hl=pt-BR) | Alertas de preço por e-mail e link de busca | Avisos em mudanças relevantes; não há garantia de frequência | Canal gratuito prioritário |
| [KAYAK](https://www.kayak.com.br/c/alertadepreco/) | Alertas externos e links | Conferir termos e formato | Complementar |
| [Aviasales Data API](https://support.travelpayouts.com/hc/en-us/articles/203956083-Requirements-for-Aviasales-data-API-access) | Dados em cache com token | Na pesquisa, 2–7 dias | Opcional para descoberta; não como confirmação |
| [Aviasales Search API](https://support.travelpayouts.com/hc/en-us/articles/210995808-How-to-get-access-to-the-Aviasales-Search-API) | Busca ao vivo | Exige 50.000 usuários ativos mensais | Adiar |
| Skyscanner, Decolar e outras | Canal público, ofertas, alertas ou API oficialmente aprovada | Indeterminado | Investigar; não presumir acesso |

Leia [busca Google Flights](https://serpapi.com/google-flights-api), [calendário](https://serpapi.com/google-flights-calendar-api) e [exploração](https://serpapi.com/google-travel-explore-api) da SerpApi. Definir moeda BRL, país Brasil e idioma pt-BR de acordo com os parâmetros documentados; validar passageiros, classe, datas, ida/volta, aeroportos e filtros suportados. A API pode exigir seleção do token de ida para obter voltas e chamadas adicionais para detalhamento. Inspecionar unidades, preço total, taxas, disponibilidade, bagagem, vendedor, deeplink e cache antes de expor UI. Se a fonte só informa “a partir de”, não converter em reserva disponível.

### Busca integrada SerpApi

A revisão documental de 01/01/2027 confirmou parâmetros e formatos de [itinerários](https://serpapi.com/google-flights-api), [calendário](https://serpapi.com/google-flights-calendar-api) e [exploração](https://serpapi.com/google-travel-explore-api). O adaptador limita chamadas aos três endpoints documentados e usa o cache do provedor quando disponível. A chamada inicial de ida e volta contém opções de ida com referência de preço. Escolher a ida usa mais uma chamada pelo token e recupera opções completas. Não se soma o preço das duas respostas. A conclusão do itinerário não confirma assentos, classe uniforme, taxas, franquia de bagagem ou reserva. Para grupos, o preço aparece com a unidade a confirmar até que a amostra real prove a semântica da fonte. O calendário e a exploração são indicativos, incluindo quando o usuário consulta um grupo.

O calendário admite intervalo de até 200 dias, conforme o contrato. O fluxo de data flexível consulta uma janela em torno da ida com permanência baseada na volta informada. A exploração aceita datas exatas ou flexíveis. As regiões apoiam-se em identificadores do Google Knowledge Graph documentados pela SerpApi ou registrados no Wikidata. [América do Sul](https://www.wikidata.org/wiki/Q18) · [América do Norte](https://www.wikidata.org/wiki/Q49) · [Ásia](https://www.wikidata.org/wiki/Q48) · [África](https://www.wikidata.org/wiki/Q15)

O seletor de origem e destino aceita aeroportos individuais ou agrupamentos locais. São Paulo e região envia GRU, CGH e VCP. Miami e região envia MIA e FLL. O contrato permite enviar os códigos separados por vírgula em uma chamada. Os resultados mantêm os aeroportos e as companhias de cada itinerário. [Parâmetros da SerpApi](https://serpapi.com/google-flights-api) · [Rota Viracopos–Fort Lauderdale da Azul](https://passagens.voeazul.com.br/en/flights-from-viracopos-to-fort-lauderdale)

**Estado** — ativada em produção no Free. Itinerários de ida e Explorar destinos foram verificados ao vivo em 01/01/2027. Calendário e seleção da volta foram exercitados com fixtures sintéticas. O painel confirmou a franquia de 250 buscas por ciclo, e a Avoa limita o uso a 200. Erros e respostas em cache podem ser gratuitos no provedor. A aplicação contabiliza toda tentativa, inclusive timeout, para manter o teto. [Planos e contabilização](https://serpapi.com/pricing) · [Termos](https://serpapi.com/legal)

## Provedores de resgate em pontos e milhas

| Provedor | Cobertura anunciada | Uso inicial |
| --- | --- | --- |
| [Seats.aero](https://docs.seats.aero/article/119-free-vs-pro-whats-included) | GOL Smiles, Azul Fidelidade, LATAM Pass e programas internacionais; cobertura variável por rota | Pesquisa externa gratuita limitada (na pesquisa, janela de 60 dias e alertas pontuais por e-mail). Cada pessoa usa conta própria, observando regras |
| [Seats.aero API](https://developers.seats.aero/reference/getting-started-p) | API de parceiros e Pro elegível; documentação distingue cache/API e recursos de OAuth/MCP | Não presumir acesso gratuito ou autorização de serviço coletivo. Avaliar autorização e preço |
| [AwardFetch](https://awardfetch.com/api) | Smiles, LATAM Pass, TudoAzul e outras fontes | Candidata comercial opcional, desabilitada por padrão |
| [EconoMilha](https://www.economilha.com/integracao-api) | Programas nacionais/internacionais, valores em dinheiro e milhas | Solicitar proposta quando autorizado e útil |
| [Moblix](https://atendimento.moblix.com.br/) | Programas e tarifas de fornecedores | Candidata comercial opcional |

A página de planos da AwardFetch informa que as 100 buscas de teste são no site. A API usa saldo pago no plano Pro ou franquia paga no plano Agência. A Avoa não contrata esses planos. [Planos AwardFetch](https://awardfetch.com/planos) · [Documentação da API](https://awardfetch.com/docs/api)

A API Partner do Seats.aero exige chave de parceiro ou Pro elegível. Seu MCP admite buscas anônimas em cache até 60 dias, com limite anunciado de mil requisições por IP por dia, para aplicativos e assistentes de IA. A documentação direciona outros aplicativos ao OAuth com conta Pro por titular. O Project Milhas oferece pesquisa externa e alerta pontual gratuito, com conferência do resgate no programa. [Seats.aero Free vs. Pro](https://docs.seats.aero/article/119-free-vs-pro-whats-included) · [MCP](https://developers.seats.aero/reference/mcp-overview) · [OAuth](https://developers.seats.aero/reference/overview) · [Termos](https://seats.aero/terms)

EconoMilha oferece API comercial de busca e histórico sob proposta, com créditos contratados válidos por seis meses. Nenhuma franquia gratuita para o aplicativo foi publicada na página de integração. [EconoMilha API](https://www.economilha.com/integracao-api)

A pesquisa encontrou as páginas públicas de campanhas e transferências da Livelo e da Esfera. A Avoa as vincula no mural de milhas. Também há links oficiais para consultar resgates na Smiles, LATAM Pass e Azul Fidelidade. Na pesquisa atual, nenhum desses programas publicou uma API gratuita documentada para o uso da Avoa. A API NDC da LATAM e as APIs B2B da Azul documentam acesso de agências credenciadas. [Livelo](https://www.livelo.com.br/ofertas) · [Esfera](https://www.esfera.com.vc/transfira-pontos-esfera) · [LATAM Trade NDC](https://www.latamtrade.com/en_uk/procom/connection-via-ndc-api) · [Azul B2B](https://github.com/voeazul/middleware-b2b/blob/main/docs/pt-br/faq/readme.md)

**Estratégia sem custo:** adaptador external/manual sólido para Smiles, LATAM Pass e Azul Fidelidade, opção para TAP, Iberia, AAdvantage e outros. Abrir sites oficiais com parâmetros aceitos, oferecer copiar pesquisa, cadastrar cotação manual e importar alertas autorizados. Pesquisar provedores adicionais com acesso autorizado realmente gratuito. Se não houver opção viável, manter comparador funcional a partir dos dados obtidos, sem alegar cobertura ao vivo. A arquitetura deve aceitar novos adaptadores com capacidade de search/calendar/explore configurável por fonte.

## Fontes de campanhas

| Prioridade | Fonte | Método candidato |
| --- | --- | --- |
| P0 | [Livelo](https://www.livelo.com.br/ofertas) | Newsletter e central oficial permitida |
| P0 | [Esfera](https://www.esfera.com.vc/) | Comunicações e páginas de ofertas |
| P0 | [Smiles](https://www.smiles.com.br/) | Campanhas oficiais, regulamentos e e-mails |
| P0 | [LATAM Pass](https://latampass.latam.com/br/pt) | Campanhas de fidelidade e regulamentos |
| P0 | [Azul Fidelidade](https://www.voeazul.com.br/) | E-mails, ofertas e regulamentos |
| P0 | [LATAM](https://www.latamairlines.com/br/pt), [GOL](https://www.voegol.com.br/), [Azul](https://passagens.voeazul.com.br/) | Promoções de passagens, cupons, newsletters |
| P0 | [Melhores Destinos](https://www.melhoresdestinos.com.br/indicacao), [Passageiro de Primeira](https://passageirodeprimeira.com/) | Newsletters e outros canais autorizados |
| P1 | [Pontos pra Voar](https://pontospravoar.com/), [Melhores Cartões](https://www.melhorescartoes.com.br/), [Viaja na Milha](https://viajanamilha.com.br/) | Canais autorizados, inclusão manual |
| P1 | Bancos, cartões, TAP, Iberia, Qatar, AAdvantage e similares | E-mail e páginas permitidas, conforme interesse |
| P1 | Agências/OTAs: Decolar, outros vendedores confiáveis | Ofertas por newsletter/integração autorizada e link |
| Geral | Instagram, Telegram, WhatsApp, redes e aplicativos | Compartilhar texto/link voluntariamente. Sem varrer grupos privados |

RSS somente quando a fonte realmente disponibilizar e permitir. Não pressupor /feed funcional. Usar páginas oficiais para condição/regulamento e a fonte de cotação para preço/disponibilidade. Se não houver acesso automático permitido, fornecer canal manual ou alertas originais. Avisos individualizados devem manter o escopo do titular. Notícias diárias são úteis para descoberta, mas podem perder campanhas rápidas.

## Cota e orçamento

A meta é zero gasto. As cotas gratuitas devem ser revalidadas com o plano real. Para exemplo de 250 chamadas mensais da SerpApi:

| Categoria | Chamadas máximas sugeridas |
| --- | ---: |
| Interativas (incluindo retornos/detalhes) | 140 |
| Exploração (uma origem por dia) | 31 |
| Revalidação prioritária | 49 |
| Reserva | 30 |
| Total | 250 |

Configuração server-side com limite total, alocação ajustável por finalidade, rate limit por membro e período real de renovação. Reservar atomicamente antes da chamada, inclusive retry; reconciliar somente com dados confiáveis do provedor, evitar subcontagem em timeout. Limitar quantidade de datas/rotas por operação e mostrar estimativa de chamadas. Reutilizar cache autorizado, consolidar a mesma consulta simultânea. Aos 80%, reduzir descoberta/revalidações. No teto, mostrar opções externas e permitir administração de reservas ainda dentro da cota. Desabilitar upgrade/overage. Não criar múltiplas contas para contornar limites.

Monitorar dez rotas a cada 15 min custaria 28.800 chamadas em 30 dias, se uma chamada por rota. Por isso, usar alertas gratuitos e campanhas como gatilhos; não fazer polling indiscriminado. Se fornecedor oferecer somente valor comercial, deixar desativado.

### Ativar uma conta já autorizada

1. Confirme o Free, sem renovação antecipada automática ou créditos extras, e use uma chave dedicada a este app. Se houver consumo externo no ciclo atual, mantenha o limite ajustado à disponibilidade remanescente até a próxima renovação.
2. Aplique a migração `002_flight_search.sql` junto das demais. Configure `SERPAPI_KEY`, `SERPAPI_MONTHLY_CAP` de 1 a 250 e `SERPAPI_BILLING_ANCHOR` no formato UTC `AAAA-MM-DDTHH:mm:ssZ` com a data e horário de renovação da conta. A aplicação repete o dia e horário por mês e usa o último dia nos meses mais curtos. Se o fornecedor mudar o ciclo, suspenda as chamadas enquanto reconcilia o saldo e a âncora.
3. Configure um `SERPAPI_CURSOR_SECRET` aleatório com pelo menos 32 caracteres, independente da chave SerpApi, e informe `ALLOWED_ORIGINS` com as origens HTTPS exatas separadas por vírgulas. Publique a função `search` somente em ambiente autorizado. O gateway aceita tokens modernos e a função autentica com o Supabase e verifica vínculo familiar ativo antes de qualquer reserva. A volta usa cursor vinculado ao usuário e aos parâmetros por até 20 minutos.
4. Mantenha `SERPAPI_CACHE_SECONDS=0` até ter retenção autorizada e limpeza programada. A deduplicação de pedidos em andamento e as cotas funcionam sem guardar resultados. Quando houver permissão, use de 1 a 900 segundos. Configure uma limpeza periódica do cache de acordo com a retenção permitida, removendo linhas com `expires_at <= clock_timestamp()` em `milhas_private.flight_search_leases`. A aplicação também descarta linhas expiradas ao reservar novas consultas. Remova reservas de `milhas_private.flight_search_usage` com mais de 65 dias, prazo usado para quotas e operação.
5. Verifique o painel antes de consultar. A aplicação limita a três tentativas por minuto por membro e 45 por hora no projeto. Calendário e exploração dividem até 25% do orçamento mensal e são suspensos após consumo global de 80%, quando o teto mensal é de pelo menos cinco chamadas. Cada etapa de ida ou volta é contabilizada separadamente. A chamada autorizada inicial usa um crédito previsto. A volta, o calendário e a exploração precisam de orçamento adicional.

## Piloto de avaliação

Para cada integração real disponível, registrar exemplos de rotas domésticas (CNF/GRU, CNF/REC) e internacionais (GRU/MIA, GRU/LIS), voo direto/conexão, uma e quatro pessoas, ida e volta e datas flexíveis. Escolher datas futuras no momento do teste. Usar amostra proporcional à disponibilidade e quota, confrontar com fonte original no mesmo período, registrar discrepâncias de preço/assentos/taxas, latência, cota gasta, cache, falha e direitos. Para provedores sem chave, usar documentação/fixtures e marcar pendência. Nenhum teste comercial sem autorização.

Referências de infraestrutura: [Supabase pricing](https://supabase.com/pricing), [Edge Functions pricing](https://supabase.com/docs/guides/functions/pricing), [Supabase Cron](https://supabase.com/docs/guides/cron), [Cloudflare Pages](https://developers.cloudflare.com/pages/functions/pricing/), [Apps Script quotas](https://developers.google.com/apps-script/guides/services/quotas), [Telegram Bot FAQ](https://core.telegram.org/bots/faq).

### Comparação de serviços e leitura de resgates — 01/01/2027

A [SearchApi](https://www.searchapi.io/google-flights-api) é outra integração de Google Flights para tarifas em dinheiro, com [teste e planos](https://www.searchapi.io/pricing). O [Skyscanner](https://www.partners.skyscanner.net/contact/travel-api) restringe a API ao uso comercial aprovado. A [Duffel](https://duffel.com/pricing) é voltada à emissão e pode cobrar por volume de pesquisas em relação às reservas. Mantivemos a SerpApi já configurada.

Os acessos de API verificados na [Seats.aero](https://docs.seats.aero/article/119-what-does-pro-include), [AwardFetch](https://awardfetch.com/planos) e [EconoMilha](https://www.economilha.com/integracao-api) têm requisitos pagos ou comerciais. Na Avoa, a consulta externa inclui o [buscador de pontos Azul](https://passagens.voeazul.com.br/pt/buscador-de-pontos). O feed pode indicar um preço com taxas adicionais. Se houver um valor preciso no resumo, ele prevalece sobre o título arredondado. Anúncios de até sete dias que coincidem com os aeroportos são apresentados separadamente. A cotação salva exige data, cabine, passageiros e disponibilidade compatíveis. O ponto de equilíbrio usa o preço total em reais menos os adicionais informados, dividido pela avaliação do ponto na carteira. Não representa uma tarifa da companhia.
