# 05 — Monitoramento e notificações

## Objetivo

Acompanhar continuamente fontes autorizadas sem computador local ligado. Descobrir campanhas anunciadas e quedas de preço por caminhos diferentes, consolidar os achados e avisar rapidamente quando houver benefício relevante. Não garantir detecção de todas as promoções do mercado. A latência de publicação/recebimento de cada canal é externa.

```mermaid
flowchart TD
  A["Gmail e alertas externos"] --> E["Eventos idempotentes"]
  B["Feeds e páginas autorizadas"] --> E
  C["API de preços"] --> E
  D["Cadastro manual"] --> E
  E --> F["Extração e normalização"]
  F --> G["Conciliação, evidências e versões"]
  G --> H["Validade, elegibilidade e filtros"]
  H --> I["Mural e histórico"]
  H --> J["Outbox de alertas"]
  J --> K["Central, Telegram e outros canais configurados"]
```

## Canais e agendamentos

| Canal | Frequência inicial ajustável |
| --- | --- |
| Gmail dedicado | A cada 5 min via trigger Apps Script |
| Feeds/páginas autorizados | 15–60 min, ou menor intervalo permitido pelo fornecedor |
| Alertas Google Voos/KAYAK/Seats.aero | Ingestão conforme chegada; titular cria alerta no serviço e rearma avisos pontuais quando necessário |
| Explorar destinos | Até uma chamada diária para uma origem, se há quota |
| Cotações | Sob demanda e revalidação seletiva quando oportunidade corresponder a viagem |
| Expiração | A cada 15 min e filtro por tempo em leitura |
| Envio | Após ingestão ou batch a cada poucos minutos |
| Resumo e lembretes | Horário local definido por membro |

Usar timezone America/Sao_Paulo para preferências iniciais, configurável. Prazo informado pela fonte pode ter outro fuso. A meta experimental é 95% dos avisos recebidos na caixa processados e disponibilizados em até dez minutos, aferida após configuração. Newsletters de resumo diário não garantem oferta relâmpago em tempo útil.

### Adapter Gmail

Fornecer script instalável, instruções de criar caixa isolada e trigger, secret de ingestão server-side e configuração de remetentes/categorias. [Apps Script GmailApp](https://developers.google.com/apps-script/reference/gmail/gmail-app) tem permissão ampla, portanto usar caixa dedicada. [Gatilhos](https://developers.google.com/apps-script/reference/script/clock-trigger-builder) e [quotas](https://developers.google.com/apps-script/guides/services/quotas) devem ser conferidos. Em conta pessoal, a pesquisa indicava 90 min/dia de runtime de triggers; a cada 5 min são 288 execuções, média teórica máxima 18,75 s sem outras tarefas.

- Assinar newsletters públicas em endereço dedicado. Para alertas ou campanhas exclusivas, o titular pode encaminhar mensagens selecionadas com filtros e identificação de proprietário validada. Não importar caixa pessoal inteira.
- Associar mensagem privada ao membro por configuração confiável. Caso desconhecida, manter em revisão restrita a quem a importou ou responsável autorizado, sem publicar ao grupo.
- Validar host de links, remetente e origem conforme o canal; remetente sozinho não comprova autenticidade. Limitar tamanho; sanitizar texto/links, remover dados pessoais, tokens individualizados, rastreadores e anexos desnecessários.
- Fazer pedidos autenticados com assinatura e timestamp, e enviar apenas dados necessários. Idempotência por id estável da mensagem e fonte. Usar cursor/label após aceite do servidor; falhas preservam retry. Evitar reler toda a caixa. Impedir execuções concorrentes por lock.
- Parser por fonte, fixtures sintéticas e versionamento. Quando desconhecido, criar item em revisão, sem gerar preço ou benefício inventado.

### Feeds e páginas

Registrar URLs permitidas, verificar termos e formatos e usar ETag/If-Modified-Since quando suportado. Respeitar rate limits, timeout, backoff exponencial com jitter e Retry-After. Não contornar páginas bloqueadas. Não autoabrir URLs arbitrárias provenientes do conteúdo. Com falha, preservar última observação e mostrar atraso/erro. Se a fonte parar de funcionar, pode desativá-la sem afetar as demais.

## Extração e normalização

Cada fonte retorna eventos com source_id, external_id, URL canônica segura, observed_at, published_at opcional, raw_digest, extraction_version, visibilidade, campos estruturados, evidências curtas e flags de dados ausentes.

- Identificar modalidade e programa, datas e timezone, faixa de bônus, mínimo, paridade, prazo de crédito, exclusões, valor anunciado, unidade, moeda, condições e referências.
- Separar notícias com múltiplos destinos em uma campanha e múltiplas rotas/cotações relacionadas.
- Interpretar "a partir de", "até", "por trecho", "por pessoa", "exclusivo", porcentagens e moeda brasileira; preservar qualificador.
- Uma campanha desconhecida pode ser válida mesmo sem preço ou itinerário. Dados ausentes não devem gerar desconto calculado ou notificação de meta atingida.
- IA opcional somente para extrair/resumir campos difíceis, com mínimo de dados anonimizados, respostas estruturadas, referências e validação. Determinismo para cálculos e regras. Sem IA paga obrigatória.

## Deduplicação e versões

- Chave idempotente para evento bruto pelo identificador externo estável + fonte ou hash de conteúdo permitido.
- Campanha: identidade por identificador oficial ou combinação de programa, parceiro, categoria, período, faixa e escopo. A mesma campanha em vários canais conserva proveniências, não cria cartões duplicados. Matching incerto vai à revisão.
- Cotação: itinerário completo, data, cabine, grupo/passageiros, vendedor/programa, moeda e condição de bagagem. Preços diferentes são observações temporais. Não deduplicar produtos diferentes por compartilharem rota.
- Alterações de prazo, preço, elegibilidade ou condições criam versão/evento relevante; mesmo conteúdo não gera novo aviso. Preferir regulamento oficial para condições, cotação recente para disponibilidade.
- Separar status temporal da campanha, elegibilidade do titular e atualidade da cotação. Um erro, falta de resultados para um voo ou informação vencida não encerra automaticamente toda a campanha. Expiração por prazo declarado; sem prazo, marcar revisão.
- Usar transação para versão e outbox. Lease com expiração para jobs; retries seguros; falhas repetidas visíveis ao administrador. Evitar prometida entrega exatamente uma vez em canais que não a oferecem.

## Regras de alerta

- Categoria/programa/loja/companhia; origem e destino por aeroporto, cidade, região; data de voo e duração; máximo total em reais, pontos por programa, custo por milheiro; bônus mínimo efetivo; clube e exclusões.
- Quantidade de passageiros, cabine, bagagem, número de escalas, aeroportos alternativos e conexões conforme viagem.
- Membro, perfil de clube, saldo e preferências apenas quando autorizado. Caso não possua dado de elegibilidade, não anunciar bônus garantido; enviar "a verificar" se preferência permitir.
- Modos imediato, resumo, desligado; horários de silêncio; opção acompanhar todas as categorias. Filtros do mural não são regras de alerta automaticamente.
- Avisar nova campanha, queda relevante, prazo alterado, assentos confirmados, alerta de bônus pendente/vencimento. Alterações negativas podem corrigir aviso anterior. Não enviar a mesma versão para o mesmo membro/canal repetidamente.
- Idempotência de entrega por evento, versão relevante, membro e canal. Marcar tentativa, resultado, próximo retry. Respeitar limites dos canais.
- Uma cotação para um passageiro pode ser pista para uma viagem de quatro, mas não confirma o objetivo. O destino genérico "Europa" não prova preço para Lisboa. Colocar em categoria distinta de sugestões.

## Canais

- Central interna com lidas/não lidas, abrir detalhe, salvar, silenciar regra e revisar histórico.
- Telegram por bot controlado pela aplicação. Titular inicia o bot e confirma token temporário de vínculo gerado no site, vincular chat ao membro autenticado. Não expor saldos privados em grupos. Grupo familiar opcional somente quando explicitamente configurado. Revogar tokens/vínculos.
- E-mail de resumo opcional por serviço autorizado dentro de cota. Nunca assumir entrega se apenas enfileirado. Web push PWA futuro se plataforma e custo forem adequados.
- Em desenvolvimento, usar provider de captura local (sem envio real). Teste real de notificação apenas para destino autorizado.

## Medição e manutenção

Registrar hora de publicação quando disponível, recebimento local, extração, persistência e envio. Métricas: atraso p50/p95, campanhas válidas, duplicatas, parse errors, filas atrasadas, fonte sem sucesso, ofertas ainda úteis ao clicar, créditos de API, falsos positivos de elegibilidade. Exibir estado das integrações no painel e caminho manual de recuperação.

## Ativação da implementação

A migração `003_monitoring.sql` habilita a fila de avisos de forma transacional para inclusões e mudanças em ofertas. Importe dados pelo cadastro manual, pela caixa Gmail dedicada ou por feed aprovado. A ingestão grava a campanha no escopo privado do titular configurado em cada canal. A proveniência da importação guarda fonte, versão do extrator, identificador, impressão do conteúdo e horários. O conteúdo integral da mensagem permanece no Gmail. Campanhas com dados ambíguos aparecem em **Revisar** para conferência do titular. Veja a fonte e ajuste os campos antes de publicar.

### Gmail dedicado

1. Aplique as migrações e disponibilize a função `ingest-email` com sua validação de assinatura ativada. Escolha um titular ativo pelo UUID de `family_members.user_id`.
2. Configure `MAIL_CHANNELS` como secret da função. Cada canal tem um segredo próprio com ao menos 32 caracteres, dono fixo e lista de remetentes permitidos. Troque os endereços, domínio e política de exemplo pelos valores confirmados nas mensagens recebidas. `kind` aceita `announcement`, `editorial` ou `alert`. `timezone` só deve constar se o canal informar o fuso. `officialUrl` é um endereço público alternativo, inclusive quando a newsletter só fornece links com rastreamento. `category` e `program` podem ser fixos para canais com pauta definida.

```json
{
  "caixa-viagens": {
    "ownerId": "00000000-0000-0000-0000-000000000001",
    "secret": "SUBSTITUA_POR_SECRET_EXCLUSIVO_DO_CANAL",
    "sources": [
      {
        "id": "boletim",
        "sender": "boletim@example.com",
        "name": "Boletim autorizado",
        "kind": "editorial",
        "hosts": ["example.com"],
        "officialUrl": "https://example.com/",
        "timezone": "America/Sao_Paulo"
      }
    ]
  }
}
```

3. Na conta dedicada, crie um projeto Apps Script a partir de `integrations/apps-script/ProjectMilhas.gs` e `appsscript.json`. Habilite o serviço avançado Gmail no editor e, se o projeto usar um projeto Cloud padrão próprio, habilite a API Gmail também nesse projeto. A autorização precisa permitir leitura e alteração de marcadores de mensagens. [Serviço avançado Gmail](https://developers.google.com/apps-script/advanced/gmail).
4. Configure as propriedades do script. Use `INGEST_URL` igual a `https://SEU_PROJETO.supabase.co/functions/v1/ingest-email`, `INGEST_CHANNEL` com o nome do canal, `INGEST_SECRET` com o mesmo segredo desse canal e `INGEST_SENDERS` com o objeto abaixo. O marcador de entrada padrão é `Milhas-coletar`, substituível por `INPUT_LABEL`. Crie o marcador antes da primeira importação e aplique-o às mensagens selecionadas. Confira apenas prefixos públicos de campanha em `pathPrefixes`.

```json
{
  "boletim@example.com": {
    "hosts": ["example.com"],
    "pathPrefixes": ["/ofertas/", "/campanhas/"]
  }
}
```

5. Execute `importMilhasMail` uma vez com uma mensagem autorizada ou um modelo sintético em projeto de teste. Confira a campanha e o horário da fonte. Em caso de sucesso, instale `installMilhasTrigger`. Mensagens aceitas vão para `Milhas-importado`, resultados de origem indefinida para `Milhas-revisar-origem` e falhas transitórias permanecem no marcador inicial. `removeMilhasTrigger` desativa a coleta.

A automação lê até oito mensagens por execução e extrai somente assunto curto, fatos reconhecidos em texto simples e endereço público sem parâmetros. Mensagens somente em HTML, anexos e alertas com regras incompletas podem exigir preenchimento manual. Ofertas em e-mail têm natureza anunciada ou indicativa. Um desconto genérico e um valor “a partir de” permanecem condicionais. As prioridades de Livelo, Esfera, Smiles, LATAM Pass, Azul Fidelidade, Melhores Destinos e Passageiro de Primeira estão em [Fontes e APIs](04_FONTES_E_APIS.md). A disponibilidade de newsletters, remetentes, formatos e autorização de uso ainda deve ser testada em cada conta dedicada. Foram conferidos o [gatilho de cinco minutos](https://developers.google.com/apps-script/reference/script/clock-trigger-builder) e o [limite diário de execução de gatilhos](https://developers.google.com/apps-script/guides/services/quotas). Consulte também a [listagem por marcador](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/list) e a [atualização por mensagem](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/modify).

### Feeds RSS e Atom

A migração `004_public_feeds.sql` permite pausar e retomar um feed já coletado em **Configurações → Fontes e limites**. A pausa impede a próxima reserva e preserva o intervalo da fonte. E-mails continuam individuais. Por padrão, o feed também pertence apenas ao titular. Se a fonte pública autorizar a distribuição familiar, use um administrador como `ownerId` e inclua `authorizedFamilyRecipients` com até 12 UUIDs dos destinatários autorizados no item do feed. Só membros ativos da mesma família recebem uma cópia privada nas próximas importações. Essa opção não compartilha o histórico nem replica mensagens da caixa pessoal.

A lista `MONITOR_FEEDS` começa vazia. Habilite somente URLs de feeds cuja oferta pública, permissão, periodicidade e condições de uso tenham sido verificadas. Cada item tem os campos abaixo. `ownerId` define o escopo da oferta e `hosts` são os únicos domínios aceitos para links de campanha. Confira os domínios permitidos para requisições no adaptador `supabase/functions/monitor/feeds.ts`. Redirecionamentos e protocolos alternativos são bloqueados. A coleta respeita ETag, Last-Modified, Retry-After, tempo máximo de resposta e tamanho máximo do XML. O intervalo padrão é 60 minutos, com mínimo de 30. Falhas preservam o mural e ampliam o intervalo de nova tentativa.

A instalação Neon da Avoa coleta os RSS publicados pelo Melhores Destinos e pelo Passageiro de Primeira a cada 60 minutos. O coletor seleciona anúncios dos últimos sete dias e guarda título, link e fatos pontuais. Os anúncios recentes aparecem na aba **Todas** e os de condições ou validade incertas ficam sinalizados e também acessíveis em **A confirmar**. A primeira coleta trouxe 20 anúncios para o espaço privado configurado. As demais contas mantêm seu próprio escopo de dados. [Melhores Destinos](https://www.melhoresdestinos.com.br/melhores-destinos-na-rede) · [Feed do Passageiro de Primeira](https://passageirodeprimeira.com/feed/)

```json
[
  {
    "id": "feed-autorizado",
    "ownerId": "00000000-0000-0000-0000-000000000001",
    "url": "https://DOMINIO_CADASTRADO/CAMINHO_OFICIAL_CONFIRMADO",
    "approved": true,
    "name": "Fonte de exemplo",
    "kind": "editorial",
    "hosts": ["DOMINIO_CADASTRADO"],
    "intervalMinutes": 60,
    "timezone": "America/Sao_Paulo"
  }
]
```

### Agendamento e fila

Disponibilize a função `monitor`, configure `MONITOR_CRON_SECRET` com um segredo exclusivo de no mínimo 32 caracteres e habilite Cron e pg_net no Supabase. Em Vault, crie `milhas_project_url` com a URL do projeto e `milhas_cron_secret` com o mesmo valor da função. Use a interface do Vault para configurar os valores, mantendo o job sem segredos em texto. Os avisos internos e os feeds dependem desse agendamento na instalação remota.

```sql
select cron.schedule(
  'milhas-monitor',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'milhas_project_url')
      || '/functions/v1/monitor',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-milhas-cron-secret', (
        select decrypted_secret from vault.decrypted_secrets where name = 'milhas_cron_secret'
      )
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);
```

Consulte o [agendamento oficial de Edge Functions](https://supabase.com/docs/guides/functions/schedule-functions) e o [Vault](https://supabase.com/docs/guides/database/vault). Para pausar, use `select cron.unschedule('milhas-monitor');`. Um agendamento a cada cinco minutos gera até 8.928 invocações em um mês de 31 dias, além dos demais usos da aplicação.

O worker verifica a validade e a compatibilidade da oferta, o escopo de compartilhamento e o estado da viagem. Metas de preço e pontos com um grupo de viajantes exigem a quantidade cotada e os assentos suficientes. Campanhas programadas entram na fila a partir da abertura. Antes de reservar entrega externa, a fila revalida a versão e a vigência atual. Uma correção da versão atual pode informar perda de validade. A fila usa reserva temporária, reordena novas tentativas e preserva falhas para intervenção. O painel administrativo mostra a fila, os horários das fontes e as falhas no escopo do titular. A central contém avisos de novas versões elegíveis e correções quando uma mudança deixa a oferta incompatível com a regra que gerou o aviso anterior. O Telegram agrupa avisos simultâneos do titular, respeita o horário de silêncio e agenda o resumo para as 9h locais. Em caso de silêncio até depois das 9h, o resumo é adiado. O processamento usa lotes limitados a 12 versões e 20 ações de Telegram. Eventos concluídos da fila e importações processadas têm retenção operacional de 90 dias. Campanhas, versões e avisos da central permanecem como registros do titular. O cron adiciona um lembrete interno por lote de pontos nos 14 dias anteriores ao vencimento e um lembrete ao atingir o prazo de crédito de uma transferência registrada ainda pendente. O prazo de recuperação do lembrete de crédito é de 14 dias. Esses lembretes abrem a carteira ou a campanha e não entram no Telegram.

### Telegram

Configure `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` sem arroba e `TELEGRAM_WEBHOOK_SECRET` no servidor. Use um segredo distinto do cron e da ingestão. Ative o webhook com `setWebhook` usando a URL `https://SEU_PROJETO.supabase.co/functions/v1/telegram-webhook`, `secret_token` correspondente e `allowed_updates` igual a `["message"]`. Veja os [parâmetros oficiais do webhook](https://core.telegram.org/bots/api#setwebhook) e [links de início](https://core.telegram.org/bots/features#deep-linking).

Em **Família → Alertas**, gere um link individual, inicie o bot em uma conversa privada, consulte o vínculo e confirme no site. No app, habilite o Telegram nas regras desejadas. O envio usa texto genérico com acesso à central. A desvinculação está disponível no app e pelo comando `/stop` na conversa privada. Em caso de autorização para testar o envio, use primeiro um destinatário controlado e uma oferta sintética. A confirmação de entrega do Telegram indica aceite da API, sem confirmação de leitura.

### Verificação local e estado dos conectores

`npm test -- tests/monitor.test.ts tests/monitor-db.test.ts tests/monitor-gmail.test.ts` testa extração sintética, assinatura, contratos Gmail e Telegram, filtragem, horário, versionamento, vigência, idempotência, fila, lembretes, revogação e escopo. O PostgreSQL é exercitado em PGlite, com identidades de teste. O modo demonstração gera avisos locais ao cadastrar uma oferta compatível. A ingestão por Gmail, a coleta de feed e a entrega Telegram dependem de configuração e teste autorizados. O coletor genérico cobre RSS e Atom, com extração conservadora. A validação por fonte e os parsers especializados exigem amostras autorizadas.

### Telegram na Avoa com Neon

Para iniciar o serviço uma vez, o responsável cria o bot no [BotFather](https://core.telegram.org/bots/tutorial) com `/newbot`, guarda as três variáveis acima nos segredos da função Neon e configura [setWebhook](https://core.telegram.org/bots/api#setwebhook) para `https://HOST_DA_FUNCAO_NEON/telegram-webhook`. Verifique a URL em getWebhookInfo. Não inclua o token em prints, conversas, Git ou no frontend.

Cada pessoa acessa **Meu espaço → Alertas**, gera seu link pessoal e toca em **Iniciar** na conversa privada do bot. Depois volta à Avoa, consulta e confirma o vínculo dentro dos dez minutos e marca o Telegram nos alertas desejados. Não é necessário criar grupo. Os anúncios incompletos ficam no mural e não disparam alertas de validade confirmada.
