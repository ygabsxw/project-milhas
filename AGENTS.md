# AGENTS.md — Project Milhas

## Missão

Construir um assistente de viagens e milhas realmente utilizável por uma família brasileira. Encontrar oportunidades, comparar custos totais e alertar sobre promoções com condições transparentes. A meta inicial é custo recorrente de R$ 0 e funcionamento remoto mesmo com o computador do usuário desligado.

## Documentos e precedência

- Instruções diretas e atuais do usuário têm prioridade.
- Leia o [README.md](README.md), o [roadmap](docs/07_ROADMAP.md) e o [status](docs/STATUS.md) antes de alterar o projeto.
- Use [produto](docs/01_PRODUTO.md) e [design](docs/02_DESIGN_UX.md) para as jornadas. Use os documentos 03 a 06 para as decisões técnicas. O documento 08 orienta configuração e operação.
- Consulte a documentação oficial atual quando uma integração depender de versão, permissão, quota, formato ou preço. Se houver divergência factual, atualize este projeto e registre a decisão em STATUS. Exemplos de preços nos documentos são hipóteses ou referências datadas.
- Não trate a validação de um fornecedor como pré-requisito para todo o desenvolvimento. Continue partes independentes, implemente alternativas honestas e documente dependências externas.

## Implementação

- Comece conferindo o estado real do repositório e preserve alterações existentes. Trabalhe por entregas verticais que funcionem do frontend ao backend.
- Desenvolva autonomamente dentro do escopo. Resolva decisões de implementação reversíveis sem pedir autorização. Registre mudanças relevantes de arquitetura ou produto.
- Não compre créditos, contrate assinaturas, ative cobrança, publique dados reais, dispare mensagens para terceiros ou configure contas externas sem autorização. A implantação privada em contas já autorizadas pode ser feita conforme o pedido do usuário.
- Nunca assuma que uma API existe ou que um endpoint interno é autorizado. Não contorne autenticação, CAPTCHA, bloqueios ou limites. Um provedor pago fica desativado até contratação autorizada.
- Use adaptadores independentes e capacidades explícitas por provedor. O projeto deve ter modo local de demonstração claramente identificado, sem credenciais externas.
- Diferencie demonstração, integração implementada, integração configurada e integração validada com dados reais. Não declare que uma busca real funciona sem verificar.
- Sem resultados fictícios em produção, sem botões sem ação, sem métricas inventadas, sem esconder ausência de cobertura, dados ou chaves. Estados de erro, loading e indisponibilidade fazem parte da entrega.
- Mantenha dados monetários em centavos (ou tipo decimal exato), pontos inteiros, timestamps UTC e datas locais de viagem. Use pt-BR, BRL por padrão e preserve moedas de origem.
- Segredos exclusivamente no servidor ou serviço autorizado. Escreva .env.example com placeholders. Use RLS, escopo por membro e validação no backend. Não exponha service role no cliente.
- Preserve histórico e fonte de cada observação conforme os direitos e limites de armazenamento da origem. Não copie conteúdo integral de terceiros.
- Evite complexidade sem benefício. TypeScript estrito, funções pequenas, módulos por domínio, dependências justificadas, componentes reutilizáveis, migrações versionadas e documentação de decisões.
- Priorize navegação simples em celular e computador. O design deve ser original, premium, responsivo e definido pelo agente de frontend com base em UX real.

## Verificação e progresso

- Teste os fluxos principais e os riscos relevantes: cálculos, expiração, deduplicação, filas, cotas, autenticação/RLS e isolamento de dados. Use fixtures anônimas e identificadas em desenvolvimento/teste.
- Execute lint, checagem de tipos e testes adequados ao que mudou. Rode build e um teste de navegação nas entregas de interface. Corrija falhas relevantes; não desperdice tempo com verificações repetidas ou matrizes sem benefício.
- Use testes de contrato com fixtures para provedores sem credenciais. Uma chamada real autorizada deve ter orçamento explícito. Nunca gastar cota para testes rotineiros.
- Ao concluir uma etapa, atualize docs/STATUS.md com o que existe, caminhos importantes, comandos de validação, pendências objetivas e o próximo passo. Diferencie integração local e real.
- Se faltar credencial ou ação manual de conta, documente exatamente a configuração necessária e continue o restante. O piloto de dados é uma atividade posterior à configuração, pode ocorrer em paralelo à implementação e não exige esperar 14 dias dentro de uma sessão.
- Não realize commit, push, merge, mudanças de visibilidade ou deploy por conta própria, salvo quando o usuário autorizar essas ações.
