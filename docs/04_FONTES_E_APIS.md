# 04 — Fontes, APIs, limites e validação

## Política de integração

Este documento parte da pesquisa de 01/01/2027. Não interpretar preços, limites ou endpoints como garantia atual. Verificar documentação e condições da própria fonte antes de implementar o adaptador. Não usar APIs internas descobertas por engenharia reversa, sessões pessoais compartilhadas, evasão de CAPTCHA ou bloqueios. Priorizar dados oficiais, integrações permitidas, alertas e informações fornecidas pelo usuário.

Uma fonte necessita de registro com domínio, canal, capacidades confirmadas, autenticação, licença/termos, escopo de uso familiar, limites, política de cache/retenção, condições de redistribuição, exemplos sanitizados, horário de validação, erro esperado e responsável. Estados: candidata, avaliada, implementada, configurada, validada, pausada. São estados diferentes; só habilitar coleta automática após autorização e configuração aplicáveis.

## Provedores de passagem em reais

| Provedor | Caminho | Limite conhecido na pesquisa | Decisão |
| --- | --- | --- | --- |
| [SerpApi](https://serpapi.com/pricing) | API de terceiros para resultados Google Voos | 250 buscas/mês grátis | Primeira integração sob demanda, se ainda disponível |
| [Google Flights](https://support.google.com/travel/answer/6235879?hl=pt-BR) | Alertas de preço por e-mail e link de busca | Avisos em mudanças relevantes; não há garantia de frequência | Canal gratuito prioritário |
| [KAYAK](https://www.kayak.com.br/c/alertadepreco/) | Alertas externos e links | Conferir termos e formato | Complementar |
| [Aviasales Data API](https://support.travelpayouts.com/hc/en-us/articles/203956083-Requirements-for-Aviasales-data-API-access) | Dados em cache com token | Na pesquisa, 2–7 dias | Opcional para descoberta; não como confirmação |
| [Aviasales Search API](https://support.travelpayouts.com/hc/en-us/articles/210995808-How-to-get-access-to-the-Aviasales-Search-API) | Busca ao vivo | Exigia 50.000 usuários ativos mensais | Adiar |
| Skyscanner, Decolar e outras | Canal público, ofertas, alertas ou API oficialmente aprovada | Indeterminado | Investigar; não presumir acesso |

Leia [busca Google Flights](https://serpapi.com/google-flights-api), [calendário](https://serpapi.com/google-flights-calendar-api) e [exploração](https://serpapi.com/google-travel-explore-api) da SerpApi. Definir moeda BRL, país Brasil e idioma pt-BR de acordo com os parâmetros documentados; validar passageiros, classe, datas, ida/volta, aeroportos e filtros suportados. A API pode exigir seleção do token de ida para obter voltas e chamadas adicionais para detalhamento. Inspecionar unidades, preço total, taxas, disponibilidade, bagagem, vendedor, deeplink e cache antes de expor UI. Se a fonte só informa “a partir de”, não converter em reserva disponível.

## Provedores de resgate em pontos e milhas

| Provedor | Cobertura anunciada | Uso inicial |
| --- | --- | --- |
| [Seats.aero](https://docs.seats.aero/article/119-free-vs-pro-whats-included) | GOL Smiles, Azul Fidelidade, LATAM Pass e programas internacionais; cobertura variável por rota | Pesquisa externa gratuita limitada (na pesquisa, janela de 60 dias e alertas pontuais por e-mail). Cada pessoa usa conta própria, observando regras |
| [Seats.aero API](https://developers.seats.aero/reference/getting-started-p) | API de parceiros e Pro elegível; documentação distingue cache/API e recursos de OAuth/MCP | Não presumir acesso gratuito ou autorização de serviço coletivo. Avaliar autorização e preço |
| [AwardFetch](https://awardfetch.com/api) | Smiles, LATAM Pass, TudoAzul e outras fontes | Candidata comercial opcional, desabilitada por padrão |
| [EconoMilha](https://www.economilha.com/integracao-api) | Programas nacionais/internacionais, valores em dinheiro e milhas | Solicitar proposta quando autorizado e útil |
| [Moblix](https://atendimento.moblix.com.br/) | Programas e tarifas de fornecedores | Candidata comercial opcional |

Na pesquisa, a AwardFetch anunciava teste gratuito de 100 buscas **no site**, pacote de R$ 97 por 1.000 créditos e até quatro créditos por data, com página de planos mostrando entrada de R$ 100. Vinte idas e voltas, com oito créditos cada, usariam aproximadamente R$ 15,52 de valor do pacote de R$ 97. Preço de entrada, forma de cobrança, validade, cobertura, número de assentos e permissões ainda precisam de confirmação. Não tratar o teste web como API grátis, nem comprar pacote automaticamente.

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

## Piloto de avaliação

Para cada integração real disponível, registrar exemplos de rotas domésticas (CNF/GRU, CNF/REC) e internacionais (GRU/MIA, GRU/LIS), voo direto/conexão, uma e quatro pessoas, ida e volta e datas flexíveis. Escolher datas futuras no momento do teste. Usar amostra proporcional à disponibilidade e quota, confrontar com fonte original no mesmo período, registrar discrepâncias de preço/assentos/taxas, latência, cota gasta, cache, falha e direitos. Para provedores sem chave, usar documentação/fixtures e marcar pendência. Nenhum teste comercial sem autorização.

Referências de infraestrutura: [Supabase pricing](https://supabase.com/pricing), [Edge Functions pricing](https://supabase.com/docs/guides/functions/pricing), [Supabase Cron](https://supabase.com/docs/guides/cron), [Cloudflare Pages](https://developers.cloudflare.com/pages/functions/pricing/), [Apps Script quotas](https://developers.google.com/apps-script/guides/services/quotas), [Telegram Bot FAQ](https://core.telegram.org/bots/faq).
