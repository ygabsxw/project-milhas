# Status de desenvolvimento

Atualização: 01/01/2027.

**Estado:** versão local executável na branch dev/milhas a partir de 623489b. Sem serviços configurados, envio real ou implantação.

| Fase | Estado |
| --- | --- |
| 0 — Validação | Contratos em supabase/functions/_shared/model.ts. SerpApi sob demanda com teto e ciclo explícitos, alertas e coleta manual para milhas. Detalhes em 04_FONTES_E_APIS.md |
| 1 — Fundação e design | App e layout central revisados no Chrome. OAuth, convites e RLS em 001_foundation.sql, Private.tsx e cloud.ts. Node 26.15, npm 11, Vite, TS estrito, React e Tailwind. PGlite para testes SQL sem Docker |
| 2 — Promoções | Mural, favoritos, filtros e expiração integrados. Cadastro, correção e histórico verificados no Chrome |
| 3 — Pontos/milhas | Categorias, faixas e simuladores em OfferForm e Detail. Teste histórico Smiles com fixture |
| 4 — Monitoramento | Gmail/Apps Script, feeds, cron, lembretes e Telegram configuráveis. Fila 003, escopo e pausa 004. Sem coleta nem envio real |
| 5 — Busca em reais | Busca local, SerpApi sob demanda, calendário, explorar e quotas em 002 e functions/search. Testes de contrato, sem chave |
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

## Limites e próximo passo

1. Não houve configuração de conta, migração remota, uso de cota de voos, envio ou deploy. Os contratos foram exercitados com exemplos sintéticos. A pesquisa documental de provedores está em [Fontes](04_FONTES_E_APIS.md). Nenhuma tarifa ou disponibilidade foi verificada ao vivo.
2. Em uma implantação autorizada, seguir [Operação](08_OPERACAO.md) para aplicar as migrações, habilitar Google, criar a família e validar convites e isolamento com duas contas. Docker, CLI Supabase, OAuth real e o tráfego completo entre navegador e Supabase hospedado não foram exercitados nesta máquina.
3. Ativar somente fontes permitidas. Validar a primeira consulta SerpApi com orçamento explícito. A busca automática de assentos em milhas segue sem fornecedor gratuito autorizado. As sugestões locais de aeroportos são parciais.
4. Configurar [Gmail, feeds, Cron e Telegram](05_MONITORAMENTO.md) por canal autorizado. O extrator genérico exige revisão de informações ambíguas. Regras complexas e faixas segmentadas precisam de conferência manual. Ajustar os parsers com amostras autorizadas. O monitoramento remoto ainda não está ativo.
5. Realizar o [piloto de 14 dias](07_ROADMAP.md) após a ativação para medir cobertura, precisão, duplicatas, atrasos, consumo e economia observada.
