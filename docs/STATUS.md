# Status de desenvolvimento

Atualização: 01/01/2027.

**Estado:** Avoa em produção no Cloudflare, com Neon Free, busca em reais e coleta de dois feeds editoriais. Veja o estado operacional ao final.

| Fase | Estado |
| --- | --- |
| 0 — Validação | Contratos em supabase/functions/_shared/model.ts. SerpApi sob demanda com teto e ciclo explícitos, alertas e coleta manual para milhas. Detalhes em 04_FONTES_E_APIS.md |
| 1 — Fundação e design | App e layout central revisados no Chrome. OAuth, convites e RLS em 001_foundation.sql, Private.tsx e cloud.ts. Node 26.15, npm 11, Vite, TS estrito, React e Tailwind. PGlite para testes SQL sem Docker |
| 2 — Promoções | Mural, favoritos, filtros e expiração integrados. Cadastro, correção e histórico verificados no Chrome |
| 3 — Pontos/milhas | Categorias, faixas e simuladores em OfferForm e Detail. Teste histórico Smiles com fixture |
| 4 — Monitoramento | Dois feeds editoriais e cron em produção. Gmail/Apps Script e Telegram disponíveis para configuração opcional. Fila 003, escopo e pausa 004 |
| 5 — Busca em reais | Itinerários e exploração verificados no SerpApi Free. Calendário e seleção da volta cobertos por testes de contrato. Quotas em 002 e functions/search |
| 6 — Busca em milhas | Pesquisa externa e comparação local. Sem API de resgate autorizada |
| 7 — Carteiras | Lotes, vencimento, avaliação e créditos esperados em Family.tsx |
| 8 — Viagens e estratégias | Viagens, alternativas, notas, votos e reserva em Trips.tsx. Capacidade declarada por titular com consentimento |
| 9 — Histórico | Histórico de versões, mediana por dez dias comparáveis, fontes e limites em Settings |
| 10 — Refinamento | Comparação lado a lado, reservas separadas opcionais, revisão de limites, uso de bônus e responsividade. PWA e guia de operação verificados localmente |

## Decisões

- Acesso privado familiar, mesmo que código público.
- Brasil e destinos internacionais, pt-BR, BRL e moeda original quando necessário.
- Meta R$ 0/mês, serviços pagos desativados.
- Integração de busca de milhas em tempo real somente quando houver acesso viável e autorizado. A versão gratuita admite alertas importados, links e cotação manual.
- Avoa, navegação em cinco áreas e imagens de destinos ilustrativas.
- A demonstração usa apenas um perfil e dados sintéticos no navegador. A área privada usa o adaptador Supabase com acesso por membro. O build com configuração ausente bloqueia o acesso.
- Os cálculos em `src/domain/engine.ts` separam custo equivalente de desembolso. Cobertura insuficiente do grupo, cotação incompleta ou crédito futuro mantêm a estratégia condicional. Reservas separadas exigem consentimento e saldo para os dois trechos.

## Verificações da entrega

- `npm run lint`, `npm run check:edge` e `npm run build` passaram, incluindo checagem de tipos. O build privado foi compilado também com URL e chave pública fictícias para verificar o empacotamento.
- `npm test` passou em 49 testes de oito arquivos. Inclui as migrações 001 a 004 em conjunto no PGlite, com identidades simuladas, RLS, convites, revogação, cotas, filas, versões e cálculos. A revisão reforçou a conferência dos passageiros, do teto de bônus utilizado, do início da campanha e da versão antes de avisar.
- `npm run e2e` passou em sete testes no Chrome, incluindo 15 rotas em 390×844, 768×1024 e 1440×900. Houve inspeção visual e ajuste da navegação e da densidade no celular. A jornada cobre alteração de campanha, alerta interno, elegibilidade, simulação, crédito pendente, abertura da fonte interceptada pelo teste, viagem, voto, nota e reserva. Outras jornadas cobrem comparação, filtros, histórico, carteira, expiração e persistência após recarregar.
- `npm run test:pwa` passou em um teste com o build sem credenciais, inclusive em modo offline. A lista de cache se restringe a arquivos públicos.

## Limites da primeira entrega local

1. Não houve configuração de conta, migração remota, uso de cota de voos, envio ou deploy. Os contratos foram exercitados com exemplos sintéticos. A pesquisa documental de provedores está em [Fontes](04_FONTES_E_APIS.md). Nenhuma tarifa ou disponibilidade foi verificada ao vivo.
2. Em uma implantação autorizada, seguir [Operação](08_OPERACAO.md) para aplicar as migrações, habilitar Google, criar a família e validar convites e isolamento com duas contas. Docker, CLI Supabase, OAuth real e o tráfego completo entre navegador e Supabase hospedado não foram exercitados nesta máquina.
3. Ativar somente fontes permitidas. Validar a primeira consulta SerpApi com orçamento explícito. A busca automática de assentos em milhas segue sem fornecedor gratuito autorizado. As sugestões locais de aeroportos são parciais.
4. Configurar [Gmail, feeds, Cron e Telegram](05_MONITORAMENTO.md) por canal autorizado. O extrator genérico exige revisão de informações ambíguas. Regras complexas e faixas segmentadas precisam de conferência manual. Ajustar os parsers com amostras autorizadas. O monitoramento remoto ainda não está ativo.
5. Realizar o [piloto de 14 dias](07_ROADMAP.md) após a ativação para medir cobertura, precisão, duplicatas, atrasos, consumo e economia observada.

## Implantação privada

- Avoa em Cloudflare Workers Static Assets, integrado ao repositório GitHub com `main` em produção e previews desativados. Os dois projetos Supabase existentes seguem ativos.
- Banco dedicado Neon Free em PostgreSQL 17 a 0,25 CU. Auth, Data API, migrações 001 a 005 e políticas configurados. O primeiro login verificado cria um espaço individual. As contas e os dados existentes são preservados. A interface e as permissões para os códigos de convite foram removidas. A função `avoa_identity.uid()` resolve apenas o identificador da sessão verificada para uso nas políticas e preserva o acesso restrito ao esquema `auth`.
- O Google OAuth próprio foi configurado e validado no site publicado. O login por e-mail e senha exige confirmação por código, e a recuperação revoga as sessões anteriores. O SMTP compartilhado do Neon foi mantido para o piloto de custo zero. O fluxo de cadastro e recuperação passou no Chrome com endpoints simulados. A entrega à caixa de entrada ainda depende da primeira confirmação real.
- Funções de busca, monitoramento, e-mail e Telegram publicadas no Neon. As rotas e a API de dados negam requisições sem sessão. O gateway também rejeitou um cabeçalho de gatilho enviado de fora.
- O gatilho interno roda a cada 30 minutos para respeitar a cota do compute. A primeira coleta bem-sucedida trouxe 4 anúncios do Melhores Destinos e 16 do Passageiro de Primeira para **Promoções → A confirmar** na conta configurada. São anúncios editoriais e podem ter condições ou validade a verificar. O intervalo de cada fonte é de 60 minutos. Gmail/Apps Script e Telegram precisam de configuração própria para uso opcional.
- A SerpApi Free foi ativada com duas consultas reais na interface de produção. A busca de ida GRU–GIG retornou itinerários em reais e **Explorar destinos** retornou preços indicativos partindo de GRU. O painel confirmou 2 de 250 consultas e plano de $0. A configuração operacional reserva 50 chamadas de margem e bloqueia novas consultas da Avoa após 200 por ciclo. A SerpApi mostra o dia 1º como referência de renovação. A Avoa usa 20h UTC como horário de corte interno nesse dia e mantém o cache próprio desativado.
- **Meu espaço → Perfil → Conta e segurança** permite trocar a senha com a senha atual ou definir uma senha pessoal por código. O fluxo passou no navegador com endpoints simulados. A validação de envio real depende de confirmação na caixa do titular.
- Passaram 52 testes unitários e de integração, incluindo importação e deduplicação com o papel restrito do Neon, sete jornadas de navegação, dois testes de autenticação, lint, tipos, build e checagem Deno. As políticas adicionais do monitor ficam em `integrations/neon/monitor-policies.sql` e entram no instalador de novos bancos.

### Busca por região e promoções automáticas

- A seleção aceita aeroporto específico ou um dos agrupamentos locais. São Paulo e região inclui GRU, CGH e VCP. Miami e região inclui MIA e FLL. **Buscar** executa a consulta integrada; abrir ou recarregar uma rota deixa a consulta à espera de uma ação. O padrão inclui voos com conexão e os cartões mostram operadora, aeroportos, horários e número do voo por trecho.
- Os anúncios editoriais recentes aparecem em **Todas**, com condições pendentes sinalizadas. O cadastro manual saiu dos murais de Promoções e Milhas. A área de Milhas aponta para as campanhas oficiais da Livelo e da Esfera e para os programas de resgate. A pesquisa atual não identificou uma API gratuita autorizada para integrar esses programas.
- Passaram 53 testes unitários e de integração, sete jornadas da demonstração e quatro jornadas privadas com endpoints simulados. A validação da busca por região conferiu uma única requisição com os aeroportos esperados e um resultado simulado VCP–FLL. A disponibilidade de um voo específico continua sujeita às datas e ao retorno da fonte.

### Resgates, links das publicações e Meus voos — 01/01/2027

- O monitor Neon, implantação 12, mantém a identidade de cada artigo e aceita títulos com números no caminho HTTPS apenas no RSS editorial autorizado. A validação dos links privados de e-mail continua restrita. A coleta automática das 21h UTC recuperou os links de 20/20 ofertas (antes 2/20), sem novas ofertas duplicadas, e identificou cinco resgates. O caso GRU → MCO retornou 35.480 milhas LATAM Pass mais taxas. O anúncio é indicativo e não garante assento ou data.
- Board e Detail abrem a publicação sem exigir que o usuário aprove uma notícia. A aba Anúncios explica a ausência de condições. A pesquisa iniciada no detalhe preenche a rota e aguarda a confirmação das datas antes de consultar o provedor. AwardResults separa cotações compatíveis, anúncios recentes e limite calculado com o valor do milheiro da carteira. Veja [fontes e limites](04_FONTES_E_APIS.md). A consulta automática de inventário de resgate continua dependendo de acesso autorizado.
- Meus voos usa registros de viagens reservadas, respeitando as permissões existentes. A tela inicial apresenta os próximos dois e a página /voos mostra o histórico. O importador local lê um evento .ics por vez, com conferência e sem salvar o arquivo, descrição ou localizador. Em eventos UTC, o usuário informa data e hora locais. A inclusão não sincroniza com a companhia. O desenho reúne busca e gestão das reservas, com referência ao [app da Azul](https://www.voeazul.com.br/br/pt/sua-viagem/aplicativo-azul), à [GOL](https://www.voegol.com.br/administrando-sua-viagem) e à [LATAM](https://www.latamairlines.com/br/pt/minhas-viagens).
- A PWA aplica as [áreas seguras do WebKit](https://webkit.org/blog/7929/designing-websites-for-iphone-x/) e acompanha a área visível com teclado. Testada no Chrome de 320 a 1440 px e em paisagem com recortes simulados. Resta testar em um iPhone físico na tela inicial, com teclado e rotação. O Telegram continua opcional e desligado, com passos disponíveis na aba de alertas e em [monitoramento](05_MONITORAMENTO.md).
- Validação com npm test (60), npm run check:edge, npm run lint, npm run build, npm run e2e (11), npm run test:auth (5 com serviços simulados) e npm run test:pwa (1). Sem chamadas adicionais à SerpApi ou envio de mensagens.

- Ajuste de interface móvel: cabeçalho branco aderente ao topo com margem extra na PWA em retrato, rótulos da navegação contidos na área segura e botão de inverter rota em uma coluna própria. Lint, build e 14 testes de navegador passaram, incluindo margens simuladas em retrato e paisagem, texto ampliado e troca de aeroportos.
- A abertura animada em `index.html` e `src/launch.css` cobre a verificação da sessão e a primeira carga dos dados. O login só aparece após a confirmação de que não há sessão. A animação respeita a redução de movimento e não impõe tempo mínimo. Passaram lint, build, `npm run test:auth` (6 com Neon simulado, incluindo respostas pausadas) e `npm run test:pwa` (1 offline). Inspeção no Chrome em 390×844, 844×390 e 1440×900. Falta conferir a abertura no iPhone físico.
